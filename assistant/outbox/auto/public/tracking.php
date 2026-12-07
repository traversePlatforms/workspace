<?php
declare(strict_types=1);
/* Outbox automations: opens and clicks (7 Dec 2026, PK-45; Matthew: "start the open and click tracking for automations").
 * The same approach as the other senders on this host (Peak's r.php/o.php and the Sixfold/Traverse tracker m/, api/mailtrack-lib.php):
 * first party (traverseplatforms.com, no cookies), each email gets its own random id (20 hex; nothing about the person in it), a 1x1 image
 * at the end of its HTML and its links sent through our own address, which forwards at once to the address that email really carried.
 *
 *   o.php?w=<ws>&o=<id>&s=<sig>          the open image: always the same 1x1 GIF; logs an 'open' when the signature and the send are good
 *   r.php?w=<ws>&c=<id>.<n>&s=<sig>      a link: logs a 'click' (or a mail scanner's 'scan') and forwards to link n of that email
 *
 * Signed: <sig> is an HMAC (sha256) with the workspace's own secret over the workspace, the id, the link number and the sha256 of the address,
 * so a link cannot be made up or pointed elsewhere, and the address forwarded to is read from the send's own row (track/sends.jsonl), never from
 * the link. A bad or unknown link lands on a plain page that forwards nowhere (no open redirect).
 *
 * Never wrapped (Matthew's rule: track every email, never wrap sign-in, pay or unsubscribe links): anything that is not an http(s) address
 * (mailto:, tel:, sms:, #anchors, [LINK: ...] placeholders), the unsubscribe link and anything else of Outbox's own address, unsubscribe /
 * opt-out / email-preference pages, sign-in, password and verify links, and pay links (Stripe, Square, PayPal, Venmo, Cash App, Intuit, and
 * any address with pay, checkout, invoice or billing in it). The List-Unsubscribe headers are never touched.
 *
 * When: only when an email is really handed to a sender (oaDeliver, after every gate). The shadow, the editor preview and the newsletter preview
 * record nothing: the preview only says which links would be counted (oaTrackPlan). There is no test send in Automations; if one is added it
 * must call oaDeliver with ['test' => true], which sends untracked and notes nothing.
 *
 * Data (beside the workspace, 0600): ws/<id>/track/sends.jsonl  {t:send, id, at, a, s, v, p, links[]}  and {t:fail, id, at}
 *                                     ws/<id>/track/events.jsonl {t:open|click|scan, id, at, n?, via?}
 * Never an address, a name, an IP or a browser string. Opens are rough: Apple Mail (Mail Privacy Protection) loads every image as the email
 * arrives, so opens run high; Outlook and many work mailboxes block images, so they run low. Clicks are the number to trust. */
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const OA_TRACK_SCANNER = '/bot|crawler|spider|preview|scanner|safelinks|barracuda|mimecast|proofpoint|urldefense|google-?image|facebookexternalhit|slackbot|curl|wget|python|java\/|go-http|headless/i';
const OA_TRACK_GIF = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function oaTrackDir(string $ws): string { return oaData() . '/ws/' . $ws . '/track'; }
function oaTrackSig(array $W, string $what): string {
    return substr(oaB64u(hash_hmac('sha256', 'oa-track|' . $W['id'] . '|' . $what, (string) $W['secret'], true)), 0, 22);
}
function oaTrackOpenUrl(array $W, string $id): string { return oaBase() . '/o.php?w=' . rawurlencode((string) $W['id']) . '&o=' . $id . '&s=' . oaTrackSig($W, 'o|' . $id); }
function oaTrackLinkUrl(array $W, string $id, int $n, string $url): string {
    return oaBase() . '/r.php?w=' . rawurlencode((string) $W['id']) . '&c=' . $id . '.' . $n . '&s=' . oaTrackSig($W, 'c|' . $id . '|' . $n . '|' . hash('sha256', $url));
}

/** why a link is never counted (null = it is counted). Sign-in, pay and unsubscribe links are never wrapped. */
function oaTrackSkip(string $url): ?string {
    $u = trim($url); $k = strtolower($u);
    if (str_starts_with($k, 'mailto:')) return 'email address';
    if (preg_match('#^(tel|sms):#', $k)) return 'phone number';
    if (!preg_match('#^https?://[^\s<>"\'\\\\]{1,1500}$#iD', $u)) return 'not a web address';
    if (str_starts_with($k, strtolower(oaBase()) . '/u.php') || preg_match('/unsubscribe|unsub\b|opt-?out|email-?preferences|manage-?preferences|nlunsub/i', $u)) return 'unsubscribe';
    if (str_starts_with($k, strtolower(OB_ORIGIN . OB_PATH))) return 'Outbox\'s own address';
    $p = parse_url($u); $host = strtolower((string) ($p['host'] ?? '')); $rest = (string) ($p['path'] ?? '') . '?' . (string) ($p['query'] ?? '');
    if ($host === '') return 'not a web address';
    if (preg_match('/(^|\.)(stripe\.com|square\.link|squareup\.com|square\.site|paypal\.com|paypal\.me|venmo\.com|cash\.app|intuit\.com|quickbooks\.com)$/', $host)) return 'payment';
    if (preg_match('/(^|[^a-z])(pay|checkout|invoice|billing)/i', $rest)) return 'payment';
    if (preg_match('/(^|[^a-z])(log-?in|log_in|sign-?in|signin|password|passwd|reset|oauth|sso|magic-?link|verify|auth|token)([^a-z]|$)/i', $rest) || preg_match('/^(login|signin|auth|accounts|sso)\./', $host)) return 'sign-in';
    return null;
}

/**
 * Wrap one built message (oaMessage) for one send: links through r.php, the open image before </body>. Pure: writes nothing.
 * Returns [message, links (n => address), skipped (address => why)]. The plain text gets the same links (same numbers).
 */
function oaTrackWrap(array $W, array $msg, string $id): array {
    $links = []; $skipped = [];
    $num = function (string $u) use (&$links, &$skipped): ?int {
        $why = oaTrackSkip($u); if ($why !== null) { $skipped[$u] = $why; return null; }
        $i = array_search($u, $links, true); if ($i === false) { $links[] = $u; $i = count($links) - 1; } return (int) $i;
    };
    $html = (string) preg_replace_callback('/\bhref="([^"]*)"/i', function ($m) use ($num, $W, $id) {
        $u = html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'); $i = $num($u);
        return $i === null ? $m[0] : 'href="' . oaH(oaTrackLinkUrl($W, $id, $i, $u)) . '"';
    }, (string) $msg['html']);
    $text = (string) preg_replace_callback('~\bhttps?://[^\s<>()"\']+[^\s<>().,;:!?"\']~i', function ($m) use ($num, $W, $id) {
        $i = $num($m[0]); return $i === null ? $m[0] : oaTrackLinkUrl($W, $id, $i, $m[0]);
    }, (string) $msg['text']);
    $img = oaTrackPixel($W, $id);
    $p = strripos($html, '</body>'); $html = $p === false ? $html . $img : substr($html, 0, $p) . $img . substr($html, $p);
    $msg['html'] = $html; $msg['text'] = $text; $msg['trackId'] = $id;
    return [$msg, $links, $skipped];
}
function oaTrackPixel(array $W, string $id): string { return '<img src="' . oaH(oaTrackOpenUrl($W, $id)) . '" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px">'; }

/** what would be counted in this email, for the preview (records nothing): {pixel, links: [address], skipped: [{url, why}]} */
function oaTrackPlan(array $W, array $msg): array {
    [, $links, $skipped] = oaTrackWrap($W, $msg, str_repeat('0', 20));
    $sk = []; foreach ($skipped as $u => $why) $sk[] = ['url' => $u, 'why' => $why];
    return ['pixel' => true, 'links' => array_values($links), 'skipped' => $sk];
}

/**
 * Note the send BEFORE it goes, and wrap it. $meta: a (automation or 'blast-<id>'), s (step id), v (version), p (person id).
 * Returns the tracked message, or the message as it was (trackId '') when the workspace has no secret or the note cannot be written: then
 * the links would lead nowhere, so the email goes untracked rather than broken (the other senders do the same) and the activity log says so.
 */
function oaTrackSend(array $W, array $msg, array $meta): array {
    $msg['trackId'] = '';
    if ((string) $W['secret'] === '') { oaLog((string) $W['id'], ['by' => 'tracking', 'what' => 'an email went untracked: the workspace has no secret']); return $msg; }
    $id = bin2hex(random_bytes(10));
    [$m2, $links] = oaTrackWrap($W, $msg, $id);
    $row = ['t' => 'send', 'id' => $id, 'at' => obNow(), 'a' => (string) ($meta['a'] ?? ''), 's' => (string) ($meta['s'] ?? ''), 'v' => (int) ($meta['v'] ?? 0), 'p' => (string) ($meta['p'] ?? ''), 'links' => $links];
    if (!oaTrackAppend((string) $W['id'], 'sends.jsonl', $row)) { oaLog((string) $W['id'], ['by' => 'tracking', 'what' => 'an email went untracked: the send could not be noted']); return $msg; }
    return $m2;
}
/** the sender did not take it: its numbers are left out */
function oaTrackFail(string $ws, string $id): void { if ($id !== '') oaTrackAppend($ws, 'sends.jsonl', ['t' => 'fail', 'id' => $id, 'at' => obNow()]); }
function oaTrackAppend(string $ws, string $file, array $row): bool {
    if (!oaSafeId($ws)) return false;
    $d = oaTrackDir($ws); if (!is_dir($d) && !@mkdir($d, 0700, true)) return false;
    $f = $d . '/' . $file; $new = !is_file($f);
    $ok = @file_put_contents($f, json_encode($row, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);
    if ($new) @chmod($f, 0600);
    return (bool) $ok;
}
/** the send row for an id, or null */
function oaTrackFind(string $ws, string $id): ?array {
    if (!oaSafeId($ws) || !preg_match('/^[0-9a-f]{20}$/D', $id)) return null;
    $fh = @fopen(oaTrackDir($ws) . '/sends.jsonl', 'r'); if (!$fh) return null; $o = null; $needle = '"id":"' . $id . '"';
    while (($l = fgets($fh)) !== false) { if (!str_contains($l, $needle)) continue; $r = json_decode($l, true); if (is_array($r) && ($r['t'] ?? '') === 'send' && ($r['id'] ?? '') === $id) { $o = $r; break; } }
    fclose($fh); return $o;
}

/* ---- the two endpoints' logic (o.php and r.php are thin wrappers, so the tests can call these directly) */
/** an open image request: logs an open when good. Returns true when it was counted. */
function oaTrackOpen(string $ws, string $id, string $sig, string $ua): bool {
    $W = oaSafeId($ws) ? oaWs($ws) : null; if (!$W || (string) $W['secret'] === '' || !preg_match('/^[0-9a-f]{20}$/D', $id)) return false;
    if (!hash_equals(oaTrackSig($W, 'o|' . $id), $sig)) return false;
    if (!oaTrackFind($ws, $id)) return false;
    $via = preg_match('/GoogleImageProxy/i', $ua) ? 'gmail' : (preg_match('/YahooMailProxy/i', $ua) ? 'yahoo' : (preg_match('/Outlook|Microsoft Office|ms-office/i', $ua) ? 'outlook' : ''));
    return oaTrackAppend($ws, 'events.jsonl', ['t' => 'open', 'id' => $id, 'at' => obNow()] + ($via !== '' ? ['via' => $via] : []));
}
/** a link request: the address to forward to (and the click logged), or null (then: the plain page, no redirect) */
function oaTrackClick(string $ws, string $c, string $sig, string $ua, bool $head = false): ?string {
    $W = oaSafeId($ws) ? oaWs($ws) : null; if (!$W || (string) $W['secret'] === '') return null;
    if (!preg_match('/^([0-9a-f]{20})\.(\d{1,3})$/D', $c, $m)) return null;
    $s = oaTrackFind($ws, $m[1]); if (!$s) return null;
    $n = (int) $m[2]; $u = (string) (((array) ($s['links'] ?? []))[$n] ?? '');
    if ($u === '' || !preg_match('#^https?://[^\s<>"\'\\\\]{1,1500}$#iD', $u)) return null;
    if (!hash_equals(oaTrackSig($W, 'c|' . $m[1] . '|' . $n . '|' . hash('sha256', $u)), $sig)) return null;
    $age = obNow() - (int) ($s['at'] ?? 0);
    $bot = $head || $ua === '' || ($age >= 0 && $age < 60) || preg_match(OA_TRACK_SCANNER, $ua);
    oaTrackAppend($ws, 'events.jsonl', ['t' => $bot ? 'scan' : 'click', 'id' => $m[1], 'n' => $n, 'at' => obNow()]);
    return $u;
}

/* ---- the numbers */
function oaTrackRows(string $ws, string $file): array {
    $o = []; $fh = @fopen(oaTrackDir($ws) . '/' . $file, 'r'); if (!$fh) return $o;
    while (($l = fgets($fh)) !== false) { $r = json_decode($l, true); if (is_array($r)) $o[] = $r; }
    fclose($fh); return $o;
}
/**
 * Sent, opened, clicked, by automation, by email (step) and version, and by link, for the sends of the last $days days (0 = all).
 * opened / clicked count emails (each person's email once); opens / clicks count every load and click; scans are mail scanners, never clicks.
 */
function oaTrackStats(string $ws, int $days = 30): array {
    $since = $days > 0 ? obNow() - $days * OB_DAY : 0; $S = []; $failed = [];
    foreach (oaTrackRows($ws, 'sends.jsonl') as $r) {
        if (($r['t'] ?? '') === 'fail') { $failed[(string) $r['id']] = 1; continue; }
        if (($r['t'] ?? '') === 'send' && (int) $r['at'] >= $since) $S[(string) $r['id']] = $r;
    }
    foreach ($failed as $id => $_) unset($S[$id]);
    $E = []; foreach (oaTrackRows($ws, 'events.jsonl') as $e) if (isset($S[(string) ($e['id'] ?? '')])) $E[(string) $e['id']][] = $e;
    $z = fn() => ['sent' => 0, 'opened' => 0, 'opens' => 0, 'clicked' => 0, 'clicks' => 0, 'scans' => 0, 'via' => []];
    $tot = $z(); $A = [];
    foreach ($S as $id => $s) {
        $a = (string) $s['a']; $k = (string) $s['s'] . '|' . (int) $s['v'];
        $A[$a] ??= $z() + ['emails' => []]; $A[$a]['emails'][$k] ??= $z() + ['s' => (string) $s['s'], 'v' => (int) $s['v'], 'links' => []];
        $ev = $E[$id] ?? []; $op = array_filter($ev, fn($e) => $e['t'] === 'open'); $cl = array_filter($ev, fn($e) => $e['t'] === 'click'); $sc = count(array_filter($ev, fn($e) => $e['t'] === 'scan'));
        $vias = []; foreach ($op as $e) if (!empty($e['via'])) $vias[(string) $e['via']] = 1;
        $add = function (array &$x) use ($op, $cl, $sc, $vias) { $x['sent']++; $x['opened'] += $op ? 1 : 0; $x['opens'] += count($op); $x['clicked'] += $cl ? 1 : 0; $x['clicks'] += count($cl); $x['scans'] += $sc; foreach ($vias as $v => $_) $x['via'][$v] = ($x['via'][$v] ?? 0) + 1; };
        $add($tot); $add($A[$a]); $add($A[$a]['emails'][$k]);
        $L = &$A[$a]['emails'][$k]['links'];
        foreach ((array) $s['links'] as $n => $u) $L[$u] ??= ['url' => $u, 'clicks' => 0, 'people' => 0];
        $seen = []; foreach ($cl as $e) { $u = (string) (((array) $s['links'])[(int) ($e['n'] ?? -1)] ?? ''); if ($u === '') continue; $L[$u]['clicks']++; if (!isset($seen[$u])) { $L[$u]['people']++; $seen[$u] = 1; } }
        unset($L);
    }
    foreach ($A as &$x) { foreach ($x['emails'] as &$em) { $em['links'] = array_values($em['links']); usort($em['links'], fn($p, $q) => $q['clicks'] <=> $p['clicks']); } unset($em); $x['emails'] = array_values($x['emails']); }
    unset($x);
    return ['days' => $days, 'total' => $tot, 'auto' => $A, 'failed' => count($failed)];
}
