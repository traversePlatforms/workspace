<?php
declare(strict_types=1);
/* Outbox automations: one email, built from a workspace's brand kit and a step's blocks (29 Nov 2026).
 * The light layout (plan 2c): the workspace's own logo file, short paragraphs, one button, a plain footer with the postal address and an
 * unsubscribe link. HTML (tables and inline styles, so Outlook and phones keep it) plus a plain-text copy, and the headers every email carries:
 * List-Unsubscribe (https, plus mailto when there is a sending address) and List-Unsubscribe-Post: List-Unsubscribe=One-Click (RFC 8058).
 * The editor's preview is this same code, so what you see is what would go out. Nothing here sends. */
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }
require_once __DIR__ . '/design.php';   /* full-design emails (7 Dec 2026) */

const OA_MERGE = ['first_name' => 'First name', 'class_time' => 'Class time', 'plan_name' => 'Plan name', 'company' => 'Business name', 'visits_60' => 'Check-ins in the last 60 days', 'saving_line' => 'What a membership would save (their own court fees and the plan prices)', 'visit_count' => 'Visit milestone (10, 25, 50, 100)'];
const OA_BLOCKS = ['text', 'image', 'button', 'divider', 'spacer'];

function oaH(string $s): string { return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5, 'UTF-8'); }
/** {first_name} etc., with the workspace's fallback when the person has none */
function oaMergeText(string $t, array $vals, array $fb): string {
    return (string) preg_replace_callback('/\{([a-z_]+)\}/', function ($m) use ($vals, $fb) {
        if (!isset(OA_MERGE[$m[1]])) return $m[0]; $v = trim((string) ($vals[$m[1]] ?? '')); return $v !== '' ? $v : (string) ($fb[$m[1]] ?? '');
    }, $t);
}
function oaParas(string $t): array { return array_values(array_filter(array_map('trim', preg_split('/\n\s*\n/', str_replace("\r", '', $t)) ?: []), fn($x) => $x !== '')); }

/* ---- colours: button text must pass contrast (WCAG AA 4.5:1) on the button colour */
function oaLum(string $hex): float {
    $h = ltrim($hex, '#'); if (strlen($h) === 3) $h = $h[0] . $h[0] . $h[1] . $h[1] . $h[2] . $h[2]; if (!preg_match('/^[0-9a-f]{6}$/i', $h)) return 0.0;
    $c = array_map(fn($x) => ($x = hexdec($x) / 255) <= 0.03928 ? $x / 12.92 : (($x + 0.055) / 1.055) ** 2.4, str_split($h, 2));
    return 0.2126 * $c[0] + 0.7152 * $c[1] + 0.0722 * $c[2];
}
function oaContrast(string $a, string $b): float { $x = oaLum($a); $y = oaLum($b); return round((max($x, $y) + 0.05) / (min($x, $y) + 0.05), 2); }
function oaHex(string $s): bool { return (bool) preg_match('/^#[0-9a-fA-F]{6}$/', $s); }

/* ---- unsubscribe links: a token that names the workspace and the person, signed with the workspace's own secret */
function oaB64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function oaB64ud(string $s): string { return (string) base64_decode(strtr($s, '-_', '+/'), true); }
function oaUnsubToken(array $W, string $pid, string $email): string {
    $body = $W['id'] . '|' . $pid . '|' . oaEmailHash($email);
    return oaB64u($body) . '.' . substr(oaB64u(hash_hmac('sha256', $body, (string) $W['secret'], true)), 0, 22);
}
/** [ws, person id, email hash] or null */
function oaUnsubRead(string $tok): ?array {
    $p = explode('.', $tok); if (count($p) !== 2) return null; $body = oaB64ud($p[0]); $x = explode('|', $body);
    if (count($x) !== 3 || !oaSafeId($x[0])) return null; $W = oaWs($x[0]); if (!$W || (string) $W['secret'] === '') return null;
    if (!hash_equals(substr(oaB64u(hash_hmac('sha256', $body, (string) $W['secret'], true)), 0, 22), $p[1])) return null;
    return $x;
}
/** the name customers see (a workspace can be called one thing inside Outbox and trade as another, e.g. Sixfold 365 trades as 365 Aeration & Seeding) */
function oaPublicName(array $W): string { return trim((string) ($W['publicName'] ?? '')) !== '' ? trim((string) $W['publicName']) : (string) $W['name']; }
function oaBase(): string { return OB_ORIGIN . OA_PATH; }
/** 31 Dec 2026 (Matthew: the tagline image showed broken in the approval side by side): the previews pass a relative 'a.php?...' base, which a
    srcdoc preview frame does not resolve. A relative base becomes a full address on the server that answered this request (so a test copy points
    at itself), or the live address from the command line. */
function oaAbsBase(string $b): string {
    if (preg_match('#^https?://#i', $b)) return $b;
    $h = (string) ($_SERVER['HTTP_HOST'] ?? '');
    if ($h !== '' && preg_match('/^[A-Za-z0-9.:\[\]-]+$/', $h)) {
        $https = (($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https' || ($_SERVER['SERVER_PORT'] ?? '') === '443' || !preg_match('/^(localhost|127\.|\[::1\])/', $h);   /* a real site is always https (a proxy may hide it) */
        $dir = rtrim(str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/'))), '/');
        return ($https ? 'https://' : 'http://') . $h . $dir . '/' . ltrim($b, './');
    }
    return oaBase() . '/' . ltrim($b, './');
}

/**
 * One email for one person. $v = a version {subject, pre, blocks}; $person = {id, email, first_name, ...}; $ctx = trigger facts (class_time, plan_name).
 * $assetBase: where logo files are fetched from (a.php by default; the editor preview passes the same).
 * Returns subject, pre, html, text, headers (name => value), unsubUrl.
 */
function oaMessage(array $W, array $a, array $step, array $v, array $person, array $ctx = [], ?string $assetBase = null): array {
    $B = $W['brand']; $C = $B['colors']; $fb = $W['fallbacks'];
    $vals = ['first_name' => (string) ($person['first_name'] ?? ''), 'company' => oaPublicName($W)] + $ctx;
    $M = fn(string $t) => oaMergeText($t, $vals, $fb);
    $subject = trim($M((string) $v['subject'])); $pre = trim($M((string) ($v['pre'] ?? '')));
    $email = (string) ($person['email'] ?? ''); $pid = (string) ($person['id'] ?? 'preview');
    $unsub = oaBase() . '/u.php?t=' . oaUnsubToken($W, $pid, $email);
    $assetBase ??= oaBase() . '/a.php?w=' . rawurlencode((string) $W['id']) . '&f=';
    $assetBase = oaAbsBase($assetBase);
    $fontB = oaH($B['fontBody']) . ', Arial, Helvetica, sans-serif'; $fontH = oaH($B['fontHeading']) . ', Arial, Helvetica, sans-serif';
    $html = ''; $text = [];
    $full = ($v['design'] ?? '') === 'full';   /* 7 Dec 2026: a full-design email is built by oaFullDoc below; the light layout is unchanged */
    foreach ($full ? [] : (array) $v['blocks'] as $b) {
        $t = (string) ($b['t'] ?? '');
        if ($t === 'text') {
            $val = $M((string) ($b['v'] ?? ''));
            if (!empty($b['h'])) { $html .= '<h1 style="margin:0 0 16px;font:700 22px/1.25 ' . $fontH . ';color:' . oaH($C['heading']) . '">' . oaH($val) . '</h1>'; $text[] = mb_strtoupper($val); }
            else foreach (oaParas($val) as $p) { $html .= '<p style="margin:0 0 14px;font:16px/1.55 ' . $fontB . ';color:' . oaH($C['text']) . '">' . nl2br(oaH($p), false) . '</p>'; $text[] = $p; }
        } elseif ($t === 'button' && trim((string) ($b['label'] ?? '')) !== '') {
            $lab = $M((string) $b['label']); $href = trim((string) ($b['link'] ?? ''));
            $html .= '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0"><tr><td style="border-radius:8px;background:' . oaH($C['button']) . '">'
                . '<a href="' . oaH($href) . '" style="display:inline-block;padding:13px 22px;font:700 16px/1 ' . $fontB . ';color:' . oaH($C['buttonText']) . ';text-decoration:none;border-radius:8px">' . oaH($lab) . '</a></td></tr></table>';
            $text[] = $lab . ': ' . $href;
        } elseif ($t === 'image' && trim((string) ($b['src'] ?? '')) !== '') {
            $src = preg_match('#^https://#', (string) $b['src']) ? (string) $b['src'] : $assetBase . rawurlencode((string) $b['src']);
            $html .= '<img src="' . oaH($src) . '" alt="' . oaH((string) ($b['alt'] ?? '')) . '" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:8px;margin:0 0 16px">';
        } elseif ($t === 'divider') { $html .= '<hr style="border:0;border-top:1px solid #e5e7eb;margin:20px 0">'; $text[] = '----'; }
        elseif ($t === 'spacer') { $h = max(8, min(64, (int) ($b['size'] ?? 24))); $html .= '<div style="height:' . $h . 'px;line-height:' . $h . 'px">&nbsp;</div>'; }
    }
    if (!$full && trim((string) $B['signoff']) !== '') { $html .= '<p style="margin:18px 0 0;font:16px/1.55 ' . $fontB . ';color:' . oaH($C['text']) . '">' . oaH((string) $B['signoff']) . '</p>'; $text[] = (string) $B['signoff']; }
    $addr = trim((string) $W['address']); $name = oaPublicName($W);
    $foot = '<p style="margin:0 0 6px">' . oaH($name) . ($addr !== '' ? ' · ' . oaH($addr) : '') . ((string) $W['phone'] !== '' ? ' · ' . oaH((string) $W['phone']) : '') . '</p>'
        . '<p style="margin:0">You get this email because of your account with ' . oaH($name) . '. <a href="' . oaH($unsub) . '" style="color:#4b5563">Unsubscribe</a></p>';
    $img = (string) $B['logo'] !== '' ? '<img src="' . oaH($assetBase . rawurlencode((string) $B['logo'])) . '" alt="' . oaH((string) $B['logoAlt']) . '" height="44" style="display:block;height:44px;width:auto;border:0' . (empty($B['logoName']) ? ';margin:0 0 24px' : '') . '">' : '';
    /* a square mark (logoName): the mark, then the name beside it */
    if ($img !== '' && !empty($B['logoName'])) $img = '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px"><tr><td style="padding-right:12px">' . $img . '</td><td style="font:700 20px ' . $fontH . ';color:' . oaH($C['heading']) . '">' . oaH($name) . '</td></tr></table>';
    $logo = $img !== '' ? $img : '<p style="margin:0 0 24px;font:700 20px ' . $fontH . ';color:' . oaH($C['heading']) . '">' . oaH($name) . '</p>';
    $doc = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>' . oaH($subject) . '</title></head>'
        . '<body style="margin:0;padding:0;background:' . oaH($C['bg']) . '">'
        . ($pre !== '' ? '<div style="display:none;max-height:0;overflow:hidden;opacity:0">' . oaH($pre) . str_repeat('&#847;&zwnj;&nbsp;', 30) . '</div>' : '')
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' . oaH($C['bg']) . '"><tr><td align="center" style="padding:24px 12px">'
        . '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:12px"><tr><td style="padding:32px 32px 28px">'
        . $logo . $html . '</td></tr></table>'
        . oaTaglineFoot($W, $assetBase, $fontB)
        . '<div style="max-width:600px;margin:14px auto 0;font:12px/1.5 Arial, Helvetica, sans-serif;color:#6b7280">' . $foot . '</div>'
        . '</td></tr></table></body></html>';
    $text = implode("\n\n", $text) . "\n\n--\n" . $name . ($addr !== '' ? "\n" . $addr : '') . ((string) $W['phone'] !== '' ? "\n" . $W['phone'] : '') . "\nUnsubscribe: " . $unsub . "\n";
    if ($full) [$doc, $text] = oaFullDoc($W, $v, $vals, $fb, $assetBase, $logo, $foot, $subject, $pre, $unsub);
    $S = $W['sending']; $from = trim((string) $S['fromEmail']);
    $hdr = ['From' => oaAddr((string) ($S['fromName'] !== '' ? $S['fromName'] : $name), $from !== '' ? $from : 'not-set@invalid'), 'To' => $email !== '' ? $email : 'preview@invalid', 'Subject' => $subject];
    if (trim((string) $S['replyTo']) !== '') $hdr['Reply-To'] = trim((string) $S['replyTo']);
    $hdr['List-Unsubscribe'] = '<' . $unsub . '>' . ($from !== '' ? ', <mailto:' . $from . '?subject=unsubscribe>' : '');
    $hdr['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
    $hdr['X-Outbox-Automation'] = $W['id'] . '/' . ($a['id'] ?? '') . '/' . ($step['id'] ?? '') . '/v' . (int) ($v['v'] ?? 0);
    return ['subject' => $subject, 'pre' => $pre, 'html' => $doc, 'text' => $text, 'headers' => $hdr, 'unsubUrl' => $unsub,
        'meta' => ['a' => (string) ($a['id'] ?? ''), 's' => (string) ($step['id'] ?? ''), 'v' => (int) ($v['v'] ?? 0), 'p' => $pid]];   /* for tracking (7 Dec 2026): who and which version, never the address */
}
function oaAddr(string $name, string $email): string {
    $n = trim(str_replace(["\r", "\n", '"'], ['', '', ''], $name)); if ($n === '') return $email;
    return (preg_match('/[^\x20-\x7e]/', $n) ? '=?UTF-8?B?' . base64_encode($n) . '?=' : '"' . $n . '"') . ' <' . $email . '>';
}
function oaHdrVal(string $v): string { $v = str_replace(["\r", "\n"], ' ', $v); return preg_match('/[^\x20-\x7e]/', $v) ? '=?UTF-8?B?' . base64_encode($v) . '?=' : $v; }
/** the whole message as RFC 5322 MIME: multipart/alternative, plain text first, HTML second (what SES "raw" and Graph/Gmail MIME sends take) */
function oaMime(array $m, ?string $boundary = null, ?int $date = null): string {
    $bd = $boundary ?? ('=_oa_' . bin2hex(random_bytes(12))); $L = [];
    foreach ($m['headers'] as $k => $v) $L[] = $k . ': ' . (in_array($k, ['From', 'To', 'Reply-To', 'List-Unsubscribe', 'List-Unsubscribe-Post'], true) ? str_replace(["\r", "\n"], ' ', (string) $v) : oaHdrVal((string) $v));
    $L[] = 'Date: ' . date('r', $date ?? obNow()); $L[] = 'Message-ID: <' . bin2hex(random_bytes(10)) . '@' . (parse_url(OB_ORIGIN, PHP_URL_HOST) ?: 'localhost') . '>';
    $L[] = 'MIME-Version: 1.0'; $L[] = 'Content-Type: multipart/alternative; boundary="' . $bd . '"';
    $part = fn(string $type, string $body) => "--$bd\r\nContent-Type: $type; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . rtrim(chunk_split(base64_encode($body), 76, "\r\n")) . "\r\n";
    return implode("\r\n", $L) . "\r\n\r\n" . $part('text/plain', (string) $m['text']) . $part('text/html', (string) $m['html']) . "--$bd--\r\n";
}
