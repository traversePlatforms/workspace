<?php
declare(strict_types=1);
/* Peak's newsletter sender for Posts (16 Dec 2026, Matthew: "yes build the newsletter sender for peak. Also add the ability for her to add
 * html as an option").
 *
 * Posts (traverse/post-calendar, Peak's calendar /posts-9f88b1/) writes, previews and approves Peak's newsletters; it never sends. It talks to
 * this file through post-calendar-tools/nl-bridge.php (command line only), the same four questions it asks Sixfold's field app:
 *   info      who it would go to now (a count, never a name), the sender, whether it could send at all and why not
 *   preview   {subject, pre, body, mode}: the email exactly as it arrives (footer, postal address, unsubscribe link, preheader)
 *   handoff   {post, fp, at, by, subject, pre, body, mode}: at its time, for an approved newsletter the runner has just re-checked
 *   status    {post}: how far its issue has gone (and the next sending run, about 45 seconds of sending, while it is going out)
 *
 * Why here: one Peak audience, one suppression list, one unsubscribe. The newsletter goes to the Outbox Peak workspace's own people (the
 * CourtReserve roster, opted in to marketing email), less everyone on its suppression list (Patch's opt-outs, CourtReserve's flags, our own
 * unsubscribes, SES bounces and complaints), through the same sender layer and gates as the automations (send.php oaDeliver: the code
 * switch OA_SENDING_IN_BUILD, the workspace's own sending switch that only Matthew flips, the adapter's From address and key, the postal
 * address). Matthew, 2 Dec 2026: newsletters are PROMOTIONAL, so marketing consent only. Peak desk leads, expo leads and Claire's research
 * lists are never in the workspace's people, so they can never be in the list.
 *
 * Data: outbox-auto-data/ws/peak/posts-nl/<issue>.json (the handed-over words, who approved, the queue of person ids) and
 * <issue>-sent.jsonl (one line per person id: sent or why not; never an address). Nothing sends from this build: see send.php. */
if (PHP_SAPI !== 'cli' && !defined('OA_PNL_WEB_READ')) { http_response_code(404); exit; }   /* 16 Dec 2026: api.php includes it, read only, for the Newsletters section (oaPnlIssues); a web request for this file is still 404 */
require_once __DIR__ . '/lib.php';

const OA_PNL_WS = 'peak';                 /* the Outbox workspace this sender serves */
const OA_PNL_CLIENT = 'peak';             /* and the Posts client it takes newsletters from */
const OA_PNL_APPROVERS = ['Matthew Sharpe', 'Cammie', 'Tyler'];   /* 30 Dec 2026: Tyler too (Matthew: "full control like cammie has")    /* 16 Dec 2026 (Matthew: "let cammie approve peak newsletters herself") */
const OA_PNL_MARKUP_MAX = 20000;
const OA_PNL_GAP = 1 / 12;   /* seconds between the starts of two sends: at most 12 a second, under SES's 14 */
const OA_PNL_HTML_MAX = 100000;           /* pasted HTML, characters (Gmail clips a whole email at about 102 KB) */
const OA_PNL_CSS_MAX = 40000;

function oaPnlPostsFile(): string { $e = obTestOk() ? (string) getenv('OA_POSTS_STATE') : ''; return $e !== '' ? $e : obRoot() . '/post-calendar-peak-data/state.json'; }
function oaPnlDir(): string { $d = oaData() . '/ws/' . OA_PNL_WS . '/posts-nl'; if (!is_dir($d)) @mkdir($d, 0700, true); return $d; }
function oaPnlIssue(string $iid): ?array { $j = json_decode((string) @file_get_contents(oaPnlDir() . '/' . $iid . '.json'), true); return is_array($j) ? $j : null; }
function oaPnlSave(array $is): bool {
    $p = oaPnlDir() . '/' . $is['id'] . '.json'; $t = $p . '.tmp' . bin2hex(random_bytes(3)); $s = (string) json_encode($is, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    if ($s === '' || @file_put_contents($t, $s, LOCK_EX) !== strlen($s)) { @unlink($t); return false; } @chmod($t, 0600); return @rename($t, $p);
}
function oaPnlSentLog(string $iid): string { return oaPnlDir() . '/' . $iid . '-sent.jsonl'; }
function oaPnlSentRows(string $iid): array { $o = []; foreach (@file(oaPnlSentLog($iid), FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $l) { $j = json_decode($l, true); if (is_array($j)) $o[] = $j; } return $o; }

/** the words as Posts keeps them (newlines \n, no control characters), the mode, capped */
function oaPnlClean(array $in): array {
    $mode = ($in['mode'] ?? '') === 'html' ? 'html' : 'markup';
    $c = fn($v, $n) => mb_substr(trim((string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', str_replace(["\r\n", "\r"], "\n", (string) $v))), 0, $n);
    $list = (string) ($in['list'] ?? ''); $list = isset(OA_PNL_AUDS[$list]) ? $list : 'everyone';   /* 16 Dec 2026: who it goes to (oaPnlLists) */
    return ['subject' => $c($in['subject'] ?? '', 150), 'pre' => $c($in['pre'] ?? '', 200), 'body' => $c($in['body'] ?? '', $mode === 'html' ? OA_PNL_HTML_MAX : OA_PNL_MARKUP_MAX), 'mode' => $mode, 'list' => $list];
}

/* ================================================================ pasted HTML, made safe for email */
/** a <style> block's CSS: comments, @import, @charset, @font-face and every declaration that could run code or fetch something are dropped */
function oaPnlCss(string $css, array &$cut): string {
    $css = substr($css, 0, OA_PNL_CSS_MAX);
    $css = (string) preg_replace('#/\*.*?\*/#s', '', $css);
    $n0 = strlen($css);
    $css = (string) preg_replace('/@(import|charset|namespace)\b[^;]*;?/i', '', $css);
    $css = (string) preg_replace('/@font-face\s*\{[^}]*\}/i', '', $css);
    if (strlen($css) !== $n0) $cut['css rule'] = ($cut['css rule'] ?? 0) + 1;
    $css = (string) preg_replace_callback('/([{;])([^{};]*)(?=[;}])/', function ($m) use (&$cut) {
        if (preg_match('/expression|javascript|vbscript|url\s*\(|behavior|binding|\\\\|<|&#|position\s*:\s*fixed/i', $m[2])) { $cut['css part'] = ($cut['css part'] ?? 0) + 1; return $m[1]; }
        return $m[0];
    }, $css);
    return trim(str_replace(['<', '>'], ['', '>'], $css));
}
/**
 * A whole pasted email (her own HTML page): its <style> blocks (made safe, kept), its body (design.php's whitelist: tables, inline styles,
 * classes, images and links with http(s) addresses; scripts, forms, iframes, event handlers, external CSS and JS removed) and the body tag's
 * own background. Returns css, html, text, bodyStyle, cut (what was removed, by kind).
 */
function oaPnlSanitize(string $doc): array {
    $cut = []; $css = [];
    if (preg_match_all('#<style\b[^>]*>(.*?)</style\s*>#is', $doc, $m)) foreach ($m[1] as $c) { $x = oaPnlCss($c, $cut); if ($x !== '') $css[] = $x; }
    $bodyStyle = '';
    if (preg_match('#<body\b([^>]*)>#i', $doc, $bm)) {
        if (preg_match('/\bstyle\s*=\s*("([^"]*)"|\'([^\']*)\')/i', $bm[1], $sm)) $bodyStyle = oaSafeStyle(html_entity_decode($sm[2] !== '' ? $sm[2] : ($sm[3] ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        if (preg_match('/\bbgcolor\s*=\s*["\']?(#[0-9a-f]{3,6})/i', $bm[1], $gm)) $bodyStyle = trim('background:' . $gm[1] . ($bodyStyle !== '' ? ';' . $bodyStyle : ''));
    }
    $body = preg_match('#<body\b[^>]*>(.*)</body\s*>#is', $doc, $b2) ? $b2[1] : (string) preg_replace('#<head\b.*?</head\s*>#is', '', $doc);
    $s = oaSanitizeHtml($body);
    foreach ($s['cut'] as $k => $n) $cut[$k] = ($cut[$k] ?? 0) + $n;
    unset($cut['comment']);   /* comments are dropped quietly: they are notes, not content */
    return ['css' => implode("\n", $css), 'html' => $s['html'], 'text' => $s['text'], 'bodyStyle' => $bodyStyle, 'cut' => $cut];
}
/** what was removed, as short lines for the preview */
function oaPnlCutLines(array $cut): array {
    $o = []; $css = (int) ($cut['css part'] ?? 0) + (int) ($cut['css rule'] ?? 0); unset($cut['css part'], $cut['css rule'], $cut['unsafe src']);   /* an unsafe src is the picture line below */
    if ($css) $o[] = $css . ' style rule' . ($css === 1 ? '' : 's') . ' that fetch or run something (url(), @import, expression)';
    foreach ($cut as $k => $n) {
        $o[] = match (true) {
            $k === 'unsafe href' => $n . ' link' . ($n === 1 ? '' : 's') . ' whose address is not a web, email or phone address',
            $k === 'img without a safe src' => $n . ' picture' . ($n === 1 ? '' : 's') . ' with no web address yet (left out until uploaded)',
            $k === 'on* attribute' => $n . ' script action' . ($n === 1 ? '' : 's') . ' (onclick and the like)',
            $k === 'style part' => $n . ' inline style part' . ($n === 1 ? '' : 's') . ' that fetch or run something',
            default => $n . ' × ' . $k,
        };
    }
    return $o;
}

/* ================================================================ the little markup (the "Write it here" mode), in Peak's brand */
function oaPnlInline(string $t, string $link): string {
    $t = oaH($t); $t = (string) preg_replace('/\*\*(.+?)\*\*/', '<b>$1</b>', $t);
    return (string) preg_replace_callback('/\[([^\]]{1,200})\]\((https?:\/\/[^\s)]{4,500})\)/', fn($m) => '<a href="' . $m[2] . '" style="color:' . $link . ';font-weight:700">' . $m[1] . '</a>', $t);
}
function oaPnlPlain(string $t): string { return (string) preg_replace('/\[([^\]]{1,200})\]\((https?:\/\/[^\s)]{4,500})\)/', '$1 ($2)', str_replace('**', '', $t)); }
/** [inner html, text]: # headline, ## section, ## ! call-to-action band, - list, [text](https://link), **bold**, ![alt](https://image) on its own line */
function oaPnlMarkup(array $W, string $body): array {
    $B = $W['brand']; $C = $B['colors']; $fB = oaH((string) $B['fontBody']) . ', Arial, Helvetica, sans-serif'; $fH = oaH((string) $B['fontHeading']) . ', Arial, Helvetica, sans-serif';
    $h = ''; $t = []; $band = false; $bandHtml = '';
    $flush = function () use (&$band, &$bandHtml, &$h, $C) { if ($band) { $h .= '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0"><tr><td style="background:' . oaH($C['button']) . ';border-radius:10px;padding:20px 22px">' . $bandHtml . '</td></tr></table>'; } $band = false; $bandHtml = ''; };
    foreach (preg_split('/\n\s*\n/', str_replace("\r\n", "\n", trim($body))) ?: [] as $blk) {
        $blk = trim($blk); if ($blk === '') continue;
        $ink = $band ? (string) $C['buttonText'] : (string) $C['text']; $lk = $band ? (string) $C['buttonText'] : (string) $C['heading'];
        $add = function (string $x) use (&$band, &$bandHtml, &$h) { if ($band) $bandHtml .= $x; else $h .= $x; };
        if (preg_match('/^!\[([^\]]{0,200})\]\((https?:\/\/[^\s)]{4,500})\)$/D', $blk, $m)) { $add('<img src="' . oaH($m[2]) . '" alt="' . oaH($m[1]) . '" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:8px;margin:0 0 16px">'); continue; }
        if (preg_match('/^# (.+)$/D', $blk, $m)) { $flush(); $h .= '<h1 style="margin:0 0 16px;font:800 26px/1.2 ' . $fH . ';color:' . oaH($C['heading']) . '">' . oaPnlInline($m[1], (string) $C['heading']) . '</h1>'; $t[] = mb_strtoupper(oaPnlPlain($m[1])); continue; }
        if (preg_match('/^#{2,3} (!\s*)?(.+)$/D', $blk, $m)) {
            $flush(); $t[] = mb_strtoupper(oaPnlPlain($m[2]));
            if ($m[1] !== '') { $band = true; $bandHtml = '<div style="font:800 19px/1.25 ' . $fH . ';color:' . oaH($C['buttonText']) . ';margin:0 0 8px">' . oaPnlInline($m[2], (string) $C['buttonText']) . '</div>'; }
            else $h .= '<h2 style="margin:22px 0 10px;font:800 20px/1.25 ' . $fH . ';color:' . oaH($C['heading']) . '">' . oaPnlInline($m[2], (string) $C['heading']) . '</h2>';
            continue;
        }
        $lines = explode("\n", $blk); $t[] = implode("\n", array_map('oaPnlPlain', $lines));
        $isList = count(array_filter($lines, fn($l) => preg_match('/^\s*- /', $l))) === count($lines);
        $add($isList ? '<ul style="margin:0 0 14px;padding-left:20px;font:16px/1.55 ' . $fB . ';color:' . oaH($ink) . '">' . implode('', array_map(fn($l) => '<li style="margin:0 0 4px">' . oaPnlInline((string) preg_replace('/^\s*- /', '', $l), $lk) . '</li>', $lines)) . '</ul>'
            : '<p style="margin:0 0 14px;font:16px/1.55 ' . $fB . ';color:' . oaH($ink) . '">' . implode('<br>', array_map(fn($l) => oaPnlInline($l, $lk), $lines)) . '</p>');
    }
    $flush();
    if (trim((string) $B['signoff']) !== '') { $h .= '<p style="margin:18px 0 0;font:16px/1.55 ' . $fB . ';color:' . oaH($C['text']) . '">' . oaH((string) $B['signoff']) . '</p>'; $t[] = (string) $B['signoff']; }
    return [$h, implode("\n\n", $t)];
}

/* ================================================================ one email for one person */
/** the footer every Peak newsletter carries, outside her words: name, postal address, phone, why they get it, the unsubscribe link */
function oaPnlFooter(array $W, string $unsub): array {
    $name = oaPublicName($W); $addr = trim((string) $W['address']); $ph = trim((string) $W['phone']);
    $why = 'You get this email because you opted in to email from ' . $name . '.';
    $html = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:18px 12px 26px">'
        . '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px"><tr><td align="center" style="font:12px/1.6 Arial, Helvetica, sans-serif;color:#5b6470;text-align:center">'
        . '<p style="margin:0 0 6px;font:12px/1.6 Arial, Helvetica, sans-serif;color:#5b6470"><b>' . oaH($name) . '</b>' . ($addr !== '' ? ' · ' . oaH($addr) : '') . ($ph !== '' ? ' · ' . oaH($ph) : '') . '</p>'
        . '<p style="margin:0;font:12px/1.6 Arial, Helvetica, sans-serif;color:#5b6470">' . oaH($why) . ' <a href="' . oaH($unsub) . '" style="color:#5b6470;text-decoration:underline">Unsubscribe</a></p>'
        . '</td></tr></table></td></tr></table>';
    $text = "--\n" . $name . ($addr !== '' ? "\n" . $addr : '') . ($ph !== '' ? "\n" . $ph : '') . "\n" . $why . "\nUnsubscribe: " . $unsub . "\n";
    return [$html, $text];
}
/**
 * The newsletter for one person ($person = {id, email, first_name}). Returns the same shape as render.php oaMessage (subject, pre, html, text,
 * headers, unsubUrl, meta) plus notes (what the sanitizer removed). Nothing of her own words is changed; the sender adds the preheader, the
 * footer and the headers.
 */
function oaPnlMessage(array $W, array $is, array $person): array {
    $tv = !empty($is['tv']); $postIn = (string) ($is['post'] ?? ''); $is = oaPnlClean($is); if ($tv) { $is['tv'] = 1; $is['post'] = $postIn; } $email = (string) ($person['email'] ?? ''); $pid = (string) ($person['id'] ?? 'preview');
    $unsub = oaBase() . '/u.php?t=' . oaUnsubToken($W, $pid, $email);
    [$footH, $footT] = oaPnlFooter($W, $unsub);
    $preH = $is['pre'] !== '' ? '<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">' . oaH($is['pre']) . str_repeat('&#847;&zwnj;&nbsp;', 90) . '</div>' : '';
    $notes = [];
    /* 16 Dec 2026 (Matthew: "add that contacts line to the newsletter"): one small centred line at the very top of every Peak newsletter,
       after the hidden preheader (so the inbox preview still shows the preheader), outside her HTML */
    $fromA = trim((string) ($W['sending']['fromEmail'] ?? ''));
    $add = $fromA !== '' ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F3F5F7"><tr><td align="center" style="padding:8px 12px;font:12px/1.4 Arial, Helvetica, sans-serif;color:#5D6670">Add ' . oaH($fromA) . ' to your contacts so you never miss an issue.</td></tr></table>' : '';
    $preH .= $add;
    if ($is['mode'] === 'html') {
        $s = oaPnlSanitize($is['body']); $notes = oaPnlCutLines($s['cut']);
        $doc = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>' . oaH($is['subject']) . '</title>'
            . ($s['css'] !== '' ? '<style>' . $s['css'] . '</style>' : '') . '</head>'
            . '<body style="margin:0;padding:0' . ($s['bodyStyle'] !== '' ? ';' . oaH($s['bodyStyle']) : '') . '">' . $preH . $s['html'] . $footH . '</body></html>';
        $text = ($fromA !== '' ? 'Add ' . $fromA . " to your contacts so you never miss an issue.\n\n" : '') . trim($s['text']) . "\n\n" . $footT;
    } else {
        $B = $W['brand']; $C = $B['colors']; $name = oaPublicName($W);
        [$in, $tx] = oaPnlMarkup($W, $is['body']);
        $logo = (string) $B['logo'] !== '' ? '<img src="' . oaH(oaBase() . '/a.php?w=' . rawurlencode((string) $W['id']) . '&f=' . rawurlencode((string) $B['logo'])) . '" alt="' . oaH((string) ($B['logoAlt'] ?? $name)) . '" height="48" style="display:block;height:48px;width:auto;border:0;margin:0 0 24px">'
            : '<p style="margin:0 0 24px;font:700 20px Arial, Helvetica, sans-serif;color:' . oaH($C['heading']) . '">' . oaH($name) . '</p>';
        $doc = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>' . oaH($is['subject']) . '</title></head>'
            . '<body style="margin:0;padding:0;background:' . oaH($C['bg']) . '">' . $preH
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' . oaH($C['bg']) . '"><tr><td align="center" style="padding:24px 12px 0">'
            . '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:12px"><tr><td style="padding:32px 32px 28px">' . $logo . $in . '</td></tr></table>'
            . oaTaglineFoot($W, oaBase() . '/a.php?w=' . rawurlencode((string) $W['id']) . '&f=', 'Arial, Helvetica, sans-serif')
            . '</td></tr></table>' . $footH . '</body></html>';
        $text = ($fromA !== '' ? 'Add ' . $fromA . " to your contacts so you never miss an issue.\n\n" : '') . $tx . "\n\n" . $footT;
    }
    if (strlen($doc) > 102000) $notes[] = 'The email is ' . round(strlen($doc) / 1024) . ' KB: Gmail cuts emails over about 102 KB with "View entire message".';
    $S = $W['sending']; $from = trim((string) $S['fromEmail']); $name = oaPublicName($W);
    $hdr = ['From' => oaAddr((string) ($S['fromName'] !== '' ? $S['fromName'] : $name), $from !== '' ? $from : 'not-set@invalid'), 'To' => $email !== '' ? $email : 'preview@invalid', 'Subject' => $is['subject']];
    if (trim((string) $S['replyTo']) !== '') $hdr['Reply-To'] = trim((string) $S['replyTo']);
    $hdr['List-Unsubscribe'] = '<' . $unsub . '>';   /* https one-click only (16 Dec 2026): the From address has no mailbox to read a mailto unsubscribe */
    $hdr['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
    $post = !empty($is['tv']) ? (string) ($is['post'] ?? '') : (string) ($person['post'] ?? '');   /* 16 Dec 2026: issues handed over from now on (tv) name their post in the
       tracking rows and the header; the first issue (n52b659c72f) keeps exactly the emails it started with (its rows say "newsletter-") */
    $hdr['X-Outbox-Automation'] = $W['id'] . '/posts-newsletter/' . $post;
    return ['subject' => $is['subject'], 'pre' => $is['pre'], 'html' => $doc, 'text' => $text, 'headers' => $hdr, 'unsubUrl' => $unsub, 'notes' => $notes,
        'meta' => ['a' => 'newsletter-' . $post, 's' => '', 'v' => 0, 'p' => $pid]];
}

/* ================================================================ who, and whether it can send */
/** the newsletter as the sender layer sees it: promotional, opted-in, "Live" only because a named approver approved it in Posts */
function oaPnlAuto(string $post): array { return ['id' => 'newsletter-' . $post, 'kind' => 'opted-in', 'purpose' => 'promotional', 'state' => 'Live', 'paused' => false, 'postsNl' => true]; }
/** every reason it could not send now (empty = it could). The first, in this build, is always the code switch. */
function oaPnlBlockers(array $W): array { $o = oaSendBlockers($W, oaPnlAuto('x'), oaFakeOn()); if (!oaSupOk((string) $W['id'])) $o[] = 'The suppression list could not be read.'; return $o; }
/* The always-include list (16 Dec 2026, Matthew: "yes add the staff and the 5 people. They should always recieve a newsletter, dont send
 * anything out yet."): ws/peak/always-include.json {people: [{email, name, why, by, at}]}, a data file on the server (never in git), kept by
 * hand or `cli.php`-free maintenance. Each person is added to the newsletter audience unless already in it (one email per address); the
 * suppression list and CourtReserve's unsubscribe still win (held off, with the reason). Someone not in the workspace's people gets the id
 * "ai-<16 hex of the address's sha256>", so the logs and the unsubscribe link still name an id, never an address. */
function oaPnlAlways(string $ws): array {
    $j = oaJ('ws/' . $ws . '/always-include.json', []);
    return array_values(array_filter((array) ($j['people'] ?? []), fn($x) => is_array($x) && filter_var(trim((string) ($x['email'] ?? '')), FILTER_VALIDATE_EMAIL)));
}
/** Matthew's rule (2 Dec 2026): newsletters are promotional, so everyone opted in to marketing email, less every unsubscribe and suppression;
 *  plus the always-include list. With $ids: ids (everyone), extra (person records for list people who are not in the facts) and held (name => why). */
function oaPnlAudience(array $W, bool $ids = false, string $list = 'everyone'): array {
    $ws = (string) $W['id']; $F = oaFacts($ws); $a = oaBlastAudience($W, ['who' => 'consent'], $F, true);
    if ($list !== 'everyone') {   /* a saved audience (oaPnlLists): the same people, kept to the tiers Matthew picked; refused until he picks */
        $set = oaPnlAudSet($ws, $list); if ($set === null) { $a['ids'] = []; $a['count'] = 0; $a['notReady'] = true; }
        else { $a['ids'] = array_values(array_filter($a['ids'], fn($id) => isset($set[(string) $id]))); $a['count'] = count($a['ids']); }
        $a['text'] = oaPnlLists($W, false)[$list]['text'] ?? $a['text'];
    }
    $byId = []; $byH = []; foreach ((array) ($F['people'] ?? []) as $p) { $byId[(string) $p['id']] = $p; $e = strtolower(trim((string) ($p['email'] ?? ''))); if ($e !== '') $byH[oaEmailHash($e)][] = $p; }
    $inH = []; foreach ($a['ids'] as $pid) { $e = strtolower(trim((string) ($byId[$pid]['email'] ?? ''))); if ($e !== '') $inH[oaEmailHash($e)] = 1; }
    $S = oaSup($ws); $L = empty($a['notReady']) ? oaPnlAlways($ws) : []; $added = 0; $already = 0; $held = []; $extra = []; $seen = [];
    foreach ($L as $x) {
        $e = strtolower(trim((string) $x['email'])); $h = oaEmailHash($e); if (isset($seen[$h])) continue; $seen[$h] = 1;
        $name = trim((string) ($x['name'] ?? '')) ?: $e;
        if (isset($inH[$h])) { $already++; continue; }
        $match = $byH[$h] ?? []; $why = null;
        foreach ($match as $p) { if (!empty($p['unsubscribed'])) $why = 'unsubscribed at CourtReserve'; elseif (($w = oaSupWhy($S, $p)) !== null) $why = $w; if ($why !== null) break; }
        $pid = $match ? (string) $match[0]['id'] : 'ai-' . substr($h, 0, 16);
        if ($why === null) $why = oaSupWhy($S, ['id' => $pid, 'email' => $e]);
        if ($why !== null) { $held[$name] = $why; continue; }
        $a['ids'][] = $pid; $added++; $inH[$h] = 1;
        if (!$match) $extra[$pid] = ['id' => $pid, 'email' => $e, 'first_name' => (string) (preg_split('/\s+/', $name)[0] ?? ''), 'email_ok' => true, 'unsubscribed' => false, 'tags' => ['always-include']];
    }
    $a['count'] += $added;
    $a['always'] = ['listed' => count($seen), 'added' => $added, 'already' => $already, 'held' => count($held)];
    if ($ids) { $a['extra'] = $extra; $a['held'] = $held; } else unset($a['ids']);
    return $a;
}
/* Saved audiences (16 Dec 2026, Matthew: "yes build the league players audience and show me the count"). ws/<ws>/audiences/<key>.json,
 * written by `cli.php audience-set` from the cloud computer's CourtReserve store (matthew/clients/peak-pickleball/tools/league-audience.mjs:
 * CourtReserve member ids per tier, no names or addresses). Nobody gets it until Matthew picks the tiers (`cli.php audience-pick`, his words
 * kept); until then Posts does not offer it and a handoff with it is refused. The newsletter's own rules still apply on top: marketing
 * consent, never unsubscribed or suppressed, one email per address, plus the always-include list. 'everyone' stays the default. */
const OA_PNL_AUDS = ['everyone' => 'Everyone on the newsletter list', 'league' => 'Likely league players'];
const OA_PNL_TIERS = ['A' => ['A'], 'AB' => ['A', 'B'], 'ABC' => ['A', 'B', 'C']];
function oaPnlAud(string $ws, string $key): ?array { if ($key === 'everyone' || !isset(OA_PNL_AUDS[$key])) return null; $j = oaJ('ws/' . $ws . '/audiences/' . $key . '.json', null); return is_array($j) ? $j : null; }
/** the ids (as keys) in the tiers Matthew picked; null when the audience is missing or no tiers are picked */
function oaPnlAudSet(string $ws, string $key): ?array {
    $j = oaPnlAud($ws, $key); $pick = (string) ($j['pick']['tiers'] ?? ''); if (!$j || !isset(OA_PNL_TIERS[$pick])) return null;
    $o = []; foreach (OA_PNL_TIERS[$pick] as $t) foreach ((array) ($j['tiers'][$t] ?? []) as $id) $o[(string) $id] = 1; return $o;
}
/** the lists Posts may offer: everyone, and each saved audience whose tiers Matthew picked (with $counts: how many it would reach now) */
function oaPnlLists(array $W, bool $counts = true): array {
    $ws = (string) $W['id']; $o = ['everyone' => ['name' => OA_PNL_AUDS['everyone'], 'ready' => true]];
    foreach (OA_PNL_AUDS as $k => $name) { if ($k === 'everyone') continue; $j = oaPnlAud($ws, $k); if (!$j) continue;
        $pick = (string) ($j['pick']['tiers'] ?? ''); $ok = isset(OA_PNL_TIERS[$pick]);
        $o[$k] = ['name' => $name . ($ok ? ' (tier ' . implode('+', OA_PNL_TIERS[$pick]) . ')' : ''), 'ready' => $ok, 'tiers' => $ok ? $pick : '', 'day' => (string) ($j['day'] ?? ''),
            'text' => $name . ($ok ? ', tier ' . implode(' + ', OA_PNL_TIERS[$pick]) . ': ' . implode(' ', array_map(fn($t) => $t . ': ' . (string) ($j['defs'][$t] ?? ''), OA_PNL_TIERS[$pick])) : '') . ' (CourtReserve, ' . (string) ($j['day'] ?? '') . '). Only people opted in to marketing email; never anyone unsubscribed or on the do-not-contact list.'];
    }
    if ($counts) foreach ($o as $k => &$x) if ($x['ready']) $x['count'] = (int) oaPnlAudience($W, false, $k)['count']; unset($x);
    return $o;
}
/** the counts for the report: each tier and the running totals, before and after the newsletter's rules */
function oaPnlAudCounts(array $W, string $key): array {
    $ws = (string) $W['id']; $j = oaPnlAud($ws, $key); if (!$j) return ['error' => 'no such audience'];
    $all = oaBlastAudience($W, ['who' => 'consent'], null, true); $in = array_flip($all['ids']);
    $o = ['newsletter' => (int) $all['count'], 'day' => (string) ($j['day'] ?? ''), 'pick' => $j['pick'] ?? null, 'tiers' => [], 'cumulative' => []]; $cum = [];
    foreach (['A', 'B', 'C'] as $t) { $ids = array_map('strval', (array) ($j['tiers'][$t] ?? [])); $ok = count(array_filter($ids, fn($id) => isset($in[$id])));
        $o['tiers'][$t] = ['found' => count($ids), 'onNewsletterList' => $ok]; foreach ($ids as $id) if (isset($in[$id])) $cum[$id] = 1; $o['cumulative'][implode('+', str_split(substr('ABC', 0, strpos('ABC', $t) + 1)))] = count($cum); }
    return $o;
}
function oaPnlAudSave(string $ws, string $key, array $doc, string $by): array {
    if (!isset(OA_PNL_AUDS[$key]) || $key === 'everyone') return ['ok' => false, 'error' => 'unknown audience'];
    $t = []; foreach (['A', 'B', 'C'] as $k) { $t[$k] = []; foreach ((array) ($doc['tiers'][$k] ?? []) as $id) if (preg_match('/^(cr-)?\d{1,12}$/D', (string) $id)) $t[$k][] = (string) $id; $t[$k] = array_values(array_unique($t[$k])); }
    if (!$t['A'] && !$t['B'] && !$t['C']) return ['ok' => false, 'error' => 'no ids in the audience'];
    $old = oaPnlAud($ws, $key) ?? [];
    $new = ['name' => OA_PNL_AUDS[$key], 'day' => (string) ($doc['day'] ?? ''), 'at' => obNow(), 'by' => $by, 'defs' => array_map(fn($x) => mb_substr((string) $x, 0, 600), (array) ($doc['defs'] ?? [])), 'tiers' => $t, 'pick' => $old['pick'] ?? null];
    $d = oaData() . '/ws/' . $ws . '/audiences'; if (!is_dir($d)) @mkdir($d, 0700, true);
    oaW('ws/' . $ws . '/audiences/' . $key . '.json', $new); oaLog($ws, ['by' => $by, 'what' => 'audience "' . OA_PNL_AUDS[$key] . '" saved: A ' . count($t['A']) . ', B ' . count($t['B']) . ', C ' . count($t['C']) . ' (ids only)']);
    return ['ok' => true, 'counts' => ['A' => count($t['A']), 'B' => count($t['B']), 'C' => count($t['C'])]];
}
/** Matthew picks the tiers (his words kept); 'off' takes the pick away (the audience is then not offered) */
function oaPnlAudPick(string $ws, string $key, string $tiers, string $why): array {
    $j = oaPnlAud($ws, $key); if (!$j) return ['ok' => false, 'error' => 'no such audience'];
    if ($tiers === 'off') $j['pick'] = null;
    else { if (!isset(OA_PNL_TIERS[$tiers])) return ['ok' => false, 'error' => 'tiers must be A, AB or ABC']; if (trim($why) === '') return ['ok' => false, 'error' => 'say who picked it and his words']; $j['pick'] = ['tiers' => $tiers, 'why' => mb_substr(trim($why), 0, 300), 'at' => obNow()]; }
    oaW('ws/' . $ws . '/audiences/' . $key . '.json', $j); oaLog($ws, ['by' => 'command line', 'what' => 'audience "' . OA_PNL_AUDS[$key] . '": ' . ($tiers === 'off' ? 'tiers taken away' : 'tiers ' . $tiers . ' (' . trim($why) . ')')]);
    return ['ok' => true];
}
function oaPnlInfo(array $W, string $list = 'everyone'): array {
    $a = oaPnlAudience($W, false, $list); $bl = oaPnlBlockers($W); $S = $W['sending'];
    return ['recipients' => (int) $a['count'], 'unsubs' => array_sum($a['out']), 'left' => $a['out'], 'always' => $a['always'], 'audience' => $a['text'] . ($a['always']['listed'] ? ' Plus the always-include list (staff and named people), unless unsubscribed or suppressed.' : ''), 'factsAt' => (int) $a['factsAt'],
        'address' => trim((string) $W['address']), 'mail' => !$bl, 'ready' => !$bl, 'blockers' => $bl,
        'from' => trim((string) $S['fromEmail']), 'fromName' => (string) ($S['fromName'] !== '' ? $S['fromName'] : oaPublicName($W)), 'replyTo' => trim((string) $S['replyTo']), 'html' => true,
        'list' => $list, 'listReady' => empty($a['notReady']), 'lists' => oaPnlLists($W)];
}

/** null when Posts still stands behind this issue going out now; else the reason it is held (read again before every run) */
function oaPnlCheck(array $is): ?string {
    $ap = (array) ($is['approved'] ?? []);
    $S = json_decode((string) @file_get_contents(oaPnlPostsFile()), true);
    $p = is_array($S) ? ($S['posts'][(string) ($is['post'] ?? '')] ?? null) : null;
    if (!is_array($p)) return 'its post could not be read in Posts';
    if (($p['client'] ?? '') !== OA_PNL_CLIENT || ($p['type'] ?? '') !== 'newsletter') return 'its post is not a Peak newsletter';
    if (($p['status'] ?? '') !== 'publishing') return 'its post is ' . (string) ($p['status'] ?? '?') . ' in Posts, not going out';
    $h = (string) ($p['approval']['hash'] ?? '');
    if ($h === '' || !hash_equals($h, (string) ($ap['fp'] ?? ''))) return 'its approval in Posts is not the one it was handed over with';
    if (!in_array((string) ($p['approval']['by'] ?? ''), OA_PNL_APPROVERS, true)) return 'its approval in Posts is not Matthew\'s, Cammie\'s or Tyler\'s';
    if ((int) ($p['at'] ?? 0) !== (int) ($ap['for'] ?? -1)) return 'its time changed in Posts';
    $c = oaPnlClean((array) ($p['nl'] ?? []));
    foreach (['subject', 'pre', 'body', 'mode'] as $k) if ($c[$k] !== (string) ($is[$k] ?? '')) return 'its words changed in Posts';
    if ($c['list'] !== (string) ($is['list'] ?? 'everyone')) return 'who it goes to changed in Posts';
    return null;
}

/** one sending run for an issue: about $budget seconds, twelve a second at most (SES allows 14), resumable, never anyone twice */
function oaPnlSweep(array $W, string $iid, int $budget = 45): array {
    $out = ['sent' => 0];
    $lk = @fopen(oaPnlDir() . '/send.lock', 'c'); if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) return $out + ['skipped' => 'busy'];
    try {
        $is = oaPnlIssue($iid); if (!$is || !is_array($is['sent'] ?? null) || !empty($is['sent']['done'])) return $out + ['skipped' => 'nothing to send'];
        if (($why = oaPnlCheck($is)) !== null) { $is['held'] = ['why' => $why, 'at' => obNow()]; oaPnlSave($is); return $out + ['skipped' => 'held: ' . $why]; }
        if ($bl = oaPnlBlockers($W)) { $is['held'] = ['why' => $bl[0], 'at' => obNow()]; oaPnlSave($is); return $out + ['skipped' => 'held: ' . $bl[0]]; }
        unset($is['held']);
        $done = []; foreach (oaPnlSentRows($iid) as $r) $done[(string) $r['p']] = true;
        $now = oaPnlAudience($W, true, (string) ($is['list'] ?? 'everyone')); $okNow = array_flip($now['ids']);   /* consent and suppression read again at every run */
        $F = $now['extra']; foreach ((array) (oaFacts((string) $W['id'])['people'] ?? []) as $p) $F[(string) $p['id']] = $p;
        $t0 = microtime(true); $a = oaPnlAuto((string) $is['post']); $over = false;
        foreach ((array) $is['sent']['queue'] as $pid) {
            $pid = (string) $pid; if (isset($done[$pid])) continue;
            if (microtime(true) - $t0 > $budget) { $over = true; break; }
            $row = ['p' => $pid, 'at' => obNow()];
            if (!isset($okNow[$pid]) || !isset($F[$pid])) { $row += ['ok' => false, 'stage' => 'left out now (unsubscribed, suppressed or no consent)']; }
            else {
                $m = oaPnlMessage($W, $is, $F[$pid]); unset($m['notes']);
                $ts = microtime(true); $r = oaDeliver($W, $a, $F[$pid], $m);
                if (empty($r['ok']) && !empty($r['retry'])) { $over = true; $out['retry'] = (string) ($r['error'] ?? ''); break; }   /* throttled or no answer: this person again next run */
                $row += ['ok' => !empty($r['ok']), 'stage' => !empty($r['ok']) ? 'sent' : (string) ($r['error'] ?? 'refused')];
                if (!empty($r['ok'])) $out['sent']++;
                if (!oaFakeOn() || !getenv('OA_FAST')) { $w = OA_PNL_GAP - (microtime(true) - $ts); if ($w > 0) usleep((int) ($w * 1e6)); }   /* at most 12 a second (SES allows 14) */
            }
            @file_put_contents(oaPnlSentLog($iid), json_encode($row, JSON_UNESCAPED_SLASHES) . "\n", FILE_APPEND | LOCK_EX); $done[$pid] = true;
        }
        $ok = 0; $bad = 0; foreach (oaPnlSentRows($iid) as $r) { if (!empty($r['ok'])) $ok++; else $bad++; }
        $is['sent']['ok'] = $ok; $is['sent']['bad'] = $bad; $is['sent']['n'] = $ok + $bad;
        if (!$over && count(array_diff(array_map('strval', (array) $is['sent']['queue']), array_keys($done))) === 0) { $is['sent']['done'] = true; $is['sent']['end'] = obNow(); oaLog((string) $W['id'], ['by' => 'Posts newsletter', 'what' => 'newsletter ' . $iid . ' finished: ' . $ok . ' sent, ' . $bad . ' not sent']); }
        oaPnlSave($is);
        return $out;
    } finally { flock($lk, LOCK_UN); fclose($lk); }
}
function oaPnlStatus(string $iid): array {
    $x = oaPnlIssue($iid); if (!$x) return ['issue' => null, 'sent' => null, 'held' => null];
    return ['issue' => $iid, 'sent' => is_array($x['sent'] ?? null) ? array_diff_key($x['sent'], ['queue' => 1]) + ['of' => count((array) ($x['sent']['queue'] ?? []))] : null, 'held' => $x['held'] ?? null];
}

/* ================================================================ the Newsletters section in Automations (16 Dec 2026, Matthew: "can we add
 * the newsletter to the automation section so we can view the metrics?"). Counts only, never an address. Per issue: the words' subject, who
 * approved and when, the list, sent of N and failed (its own sent log), and since it started: hard bounces and complaints that Amazon SES
 * reported for people in its queue (the suppression list, matched by address hash), unsubscribes from its own link (by person id), Amazon's
 * soft bounces (its event log; deliveries are not in the feed), and opens and clicks from tracking.php's rows for its sends. Every issue's
 * real sends go through oaDeliver, which tracks them (pixel, links; never unsubscribe, sign-in, pay, mailto or tel); test copies (oaPnlTest)
 * go straight to SES, untracked. The first issue's rows are named "newsletter-" (no post id): they are counted for the issue whose sending
 * window they fall in. */
function oaPnlIssues(array $W): array {
    $ws = (string) $W['id']; $out = [];
    $files = array_filter(glob(oaPnlDir() . '/n*.json') ?: [], fn($f) => preg_match('/\/n[0-9a-f]{10}\.json$/', $f));
    if (!$files) return [];
    $F = oaFacts($ws); $em = []; foreach ((array) ($F['people'] ?? []) as $p) { $e = strtolower(trim((string) ($p['email'] ?? ''))); if ($e !== '') $em[(string) $p['id']] = oaEmailHash($e); }
    $S = oaSup($ws); $sends = oaTrackRows($ws, 'sends.jsonl'); $events = oaTrackRows($ws, 'events.jsonl');
    $ses = []; foreach (@file(oaData() . '/ses-events.jsonl', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $l) { $r = json_decode($l, true); if (is_array($r)) $ses[] = $r; }
    $P = json_decode((string) @file_get_contents(oaPnlPostsFile()), true);
    foreach ($files as $f) {
        $is = json_decode((string) @file_get_contents($f), true); if (!is_array($is)) continue;
        $sent = (array) ($is['sent'] ?? []); $start = (int) ($sent['start'] ?? $is['at'] ?? 0); $done = !empty($sent['done']); $end = $done ? (int) ($sent['end'] ?? obNow()) : obNow();
        $q = array_map('strval', (array) ($sent['queue'] ?? [])); $inQ = array_flip($q); $hQ = []; foreach ($q as $pid) if (isset($em[$pid])) $hQ[$em[$pid]] = 1;
        $ok = 0; $bad = 0; $why = []; $last = 0;
        foreach (oaPnlSentRows((string) $is['id']) as $r) { $last = max($last, (int) ($r['at'] ?? 0)); if (!empty($r['ok'])) $ok++; else { $bad++; $k = (string) ($r['stage'] ?? 'refused'); $why[$k] = ($why[$k] ?? 0) + 1; } }
        $win = $end + 7 * OB_DAY;   /* bounces and complaints can come days later */
        $c = ['bounces' => 0, 'complaints' => 0, 'unsubs' => 0];
        foreach ($S['emails'] as $h => $x) { $at = (int) ($x['at'] ?? 0); if ($at < $start || $at > $win || !isset($hQ[$h])) continue;
            $w = (string) ($x['why'] ?? ''); if (str_starts_with($w, 'bounced')) $c['bounces']++; elseif (str_contains($w, 'spam')) $c['complaints']++; }
        foreach ($S['ids'] as $id => $x) { $at = (int) ($x['at'] ?? 0); if ($at >= $start && $at <= $win && isset($inQ[(string) $id]) && str_starts_with((string) ($x['why'] ?? ''), 'unsubscribed')) $c['unsubs']++; }
        $soft = []; $hard = []; foreach ($ses as $r) { $at = (int) ($r['at'] ?? 0); if ($at < $start || $at > $win) continue; $k = (string) ($r['kind'] ?? '');
            if ($k === 'soft bounce') $soft[$at . '|' . ($r['type'] ?? '')] = (string) ($r['type'] ?? ''); elseif (in_array($k, ['bounce', 'complaint'], true) && in_array($ws, (array) ($r['ws'] ?? []), true)) $hard[$k . '|' . $at] = 1; }
        $softBy = []; foreach ($soft as $t) { $t = preg_replace('/^Transient\//', '', $t) ?: 'other'; $softBy[$t] = ($softBy[$t] ?? 0) + 1; }
        /* opens and clicks */
        $a = 'newsletter-' . (string) $is['post']; $T = [];
        foreach ($sends as $r) { if (($r['t'] ?? '') === 'fail') { unset($T[(string) $r['id']]); continue; } if (($r['t'] ?? '') !== 'send') continue; $at = (int) $r['at'];
            if ($r['a'] === $a || ($r['a'] === 'newsletter-' && empty($is['tv']) && $at >= $start - 5 && $at <= $end + 5)) $T[(string) $r['id']] = $r; }
        $tr = null;
        if ($T) { $tr = ['sent' => count($T), 'opened' => 0, 'opens' => 0, 'clicked' => 0, 'clicks' => 0, 'scans' => 0, 'links' => []]; $o = []; $cl = [];
            $L = []; foreach ($T as $r) foreach ((array) $r['links'] as $u) $L[$u] ??= ['url' => $u, 'clicks' => 0, 'people' => 0];
            $seen = [];
            foreach ($events as $e) { $id = (string) ($e['id'] ?? ''); if (!isset($T[$id])) continue; $t = (string) ($e['t'] ?? '');
                if ($t === 'open') { $tr['opens']++; $o[$id] = 1; } elseif ($t === 'scan') $tr['scans']++;
                elseif ($t === 'click') { $tr['clicks']++; $cl[$id] = 1; $u = (string) (((array) $T[$id]['links'])[(int) ($e['n'] ?? -1)] ?? ''); if ($u !== '') { $L[$u]['clicks']++; if (!isset($seen[$id . '|' . $u])) { $seen[$id . '|' . $u] = 1; $L[$u]['people']++; } } } }
            $tr['opened'] = count($o); $tr['clicked'] = count($cl); usort($L, fn($x, $y) => $y['clicks'] <=> $x['clicks']); $tr['links'] = array_values($L); }
        $post = is_array($P) ? ($P['posts'][(string) $is['post']] ?? null) : null;
        $list = (string) ($is['list'] ?? 'everyone');
        $out[] = ['id' => (string) $is['id'], 'post' => (string) $is['post'], 'subject' => (string) ($is['subject'] ?? ''), 'by' => (string) ($is['approved']['by'] ?? ''), 'approvedAt' => (int) ($is['approved']['at'] ?? 0),
            'list' => OA_PNL_AUDS[$list] ?? $list, 'n' => count($q), 'ok' => $ok, 'bad' => $bad, 'badWhy' => $why, 'start' => $start, 'done' => $done, 'end' => $done ? (int) ($sent['end'] ?? 0) : 0, 'lastAt' => $last,
            'held' => $is['held'] ?? null, 'postStatus' => is_array($post) ? (string) ($post['status'] ?? '') : '', 'counts' => $c, 'soft' => $softBy, 'sesHard' => count($hard),
            'tracking' => $tr, 'tracked' => $tr !== null || $ok === 0];
    }
    usort($out, fn($x, $y) => $y['start'] <=> $x['start']);
    return $out;
}
/** the real SES path, checked against Amazon's mailbox simulator only (16 Dec 2026): one email built exactly as a newsletter is (raw MIME,
 *  List-Unsubscribe + One-Click) and handed to SES, whatever the switches say, because the simulator is not a person. Any other address: refused. */
function oaPnlSimCheck(array $W, string $to): array {
    if (!preg_match('/^[a-z0-9+._-]+@simulator\.amazonses\.com$/iD', $to)) return ['ok' => false, 'error' => 'Only an Amazon SES mailbox-simulator address (...@simulator.amazonses.com).'];
    if (($W['sending']['adapter'] ?? '') !== 'ses') return ['ok' => false, 'error' => 'This workspace does not send through Amazon SES.'];
    if ($bl = oaAdapterBlockers($W, 'ses', 'opted-in')) return ['ok' => false, 'error' => $bl[0]];
    $m = oaPnlMessage($W, ['subject' => 'SES path check (mailbox simulator)', 'pre' => '', 'body' => "# Path check\n\nThe sender's own check, to Amazon's mailbox simulator only.", 'mode' => 'markup', 'post' => 'p0000000000'], ['id' => 'simulator', 'email' => $to]);
    $mime = oaMime($m); $r = oaSesSend($W, $mime, $to);
    oaLog((string) $W['id'], ['by' => 'command line', 'what' => 'SES path check to the mailbox simulator: ' . (!empty($r['ok']) ? 'accepted by Amazon' : 'refused')]);
    return $r + ['headers' => array_keys($m['headers']), 'bytes' => strlen($mime)];
}
/** a TEST of a Posts newsletter (16 Dec 2026, Matthew: "Send test emails to me so i can see how it looks"): the exact email as it would go
 *  (From, Reply-To, headers, the sanitised HTML, the footer) through the real SES path, subject "[TEST] ...", to addresses on the workspace's
 *  test allowlist only (sending.testTo: Matthew's own). Its unsubscribe link is a test token that u.php answers without changing anything.
 *  It never starts, queues, approves or marks the issue; nothing is tracked. Returns one row per address: {to, ok, id|error}. */
function oaPnlTest(array $W, string $post, array $to): array {
    if (!preg_match('/^p[0-9a-f]{10}$/D', $post)) return [['to' => '', 'ok' => false, 'error' => 'No such post.']];
    $S = json_decode((string) @file_get_contents(oaPnlPostsFile()), true); $p = is_array($S) ? ($S['posts'][$post] ?? null) : null;
    if (!is_array($p) || ($p['client'] ?? '') !== OA_PNL_CLIENT || ($p['type'] ?? '') !== 'newsletter') return [['to' => '', 'ok' => false, 'error' => 'Not a Peak newsletter.']];
    if (($W['sending']['adapter'] ?? '') !== 'ses') return [['to' => '', 'ok' => false, 'error' => 'This workspace does not send through Amazon SES.']];
    if ($bl = oaAdapterBlockers($W, 'ses', 'opted-in')) return [['to' => '', 'ok' => false, 'error' => $bl[0]]];
    $allow = array_map(fn($x) => strtolower(trim((string) $x)), (array) ($W['sending']['testTo'] ?? []));
    $is = oaPnlClean((array) ($p['nl'] ?? [])); if ($is['subject'] === '' || $is['body'] === '') return [['to' => '', 'ok' => false, 'error' => 'The newsletter needs a subject and a body.']];
    $is['subject'] = mb_substr('[TEST] ' . $is['subject'], 0, 160); $is['post'] = $post;
    $out = [];
    foreach ($to as $a) {
        $a = trim((string) $a);
        if (!in_array(strtolower($a), $allow, true)) { $out[] = ['to' => $a, 'ok' => false, 'error' => 'not on the test allowlist (sending.testTo)']; continue; }
        $m = oaPnlMessage($W, $is, ['id' => 'test-nl', 'email' => 'test-send@invalid']);   /* the unsubscribe token is the test one */
        $m['headers']['To'] = $a; $m['headers']['Subject'] = $is['subject']; $m['headers']['X-Outbox-Automation'] .= ' (test)';
        $r = oaSesSend($W, oaMime($m), $a);
        $out[] = ['to' => $a, 'ok' => !empty($r['ok']), 'id' => (string) ($r['id'] ?? ''), 'error' => (string) ($r['error'] ?? '')];
    }
    oaLog((string) $W['id'], ['by' => 'command line', 'what' => 'TEST of newsletter ' . $post . ': ' . count(array_filter($out, fn($x) => $x['ok'])) . ' accepted by Amazon SES, to the test allowlist only; the issue is untouched']);
    return $out;
}
/** the newsletter switch (Posts newsletters only; never the automations' switch). On needs a ready sender and a who-and-why. */
function oaPnlSwitch(array $W, bool $on, string $who): array {
    if ($on) { if ($bl = oaAdapterBlockers($W, (string) $W['sending']['adapter'], 'opted-in')) return ['ok' => false, 'error' => 'Not ready: ' . $bl[0]]; if (trim($who) === '') return ['ok' => false, 'error' => 'Say who and why.']; }
    $W['sending']['nlOn'] = $on; $W['sending']['nlOnBy'] = mb_substr(trim($who), 0, 300); $W['sending']['nlOnAt'] = obNow(); oaWsSave($W);
    oaLog((string) $W['id'], ['by' => 'command line', 'what' => 'newsletter sending (Posts) switched ' . ($on ? 'ON' : 'off') . ($who !== '' ? ': ' . mb_substr($who, 0, 300) : '') . '; the automations\' switch is untouched']);
    return ['ok' => true, 'on' => $on];
}

/** the bridge's one call (nl-bridge.php): always an array with ok */
function oaPostsNl(string $op, array $in): array {
    if (!oaReady()) return ['ok' => false, 'error' => 'Outbox automations are not set up on this server.'];
    $W = oaWs(OA_PNL_WS); if (!$W) return ['ok' => false, 'error' => 'The Peak workspace is missing in Outbox.'];
    if ($op === 'info') return ['ok' => true] + oaPnlInfo($W, oaPnlClean($in)['list']);
    if ($op === 'preview') {
        $is = oaPnlClean($in); $m = oaPnlMessage($W, $is, ['id' => 'preview', 'email' => 'you@example.com', 'first_name' => '']);
        return ['ok' => true, 'subject' => $m['subject'], 'pre' => $m['pre'], 'html' => $m['html'], 'text' => $m['text'], 'notes' => $m['notes'], 'bytes' => strlen($m['html'])] + oaPnlInfo($W, $is['list']);
    }
    $post = (string) ($in['post'] ?? ''); if (!preg_match('/^p[0-9a-f]{10}$/D', $post)) return ['ok' => false, 'error' => 'No such post.'];
    $iid = 'n' . substr($post, 1);
    if ($op === 'status') {
        $x = oaPnlIssue($iid); $run = null;
        if ($x && is_array($x['sent'] ?? null) && empty($x['sent']['done'])) $run = oaPnlSweep($W, $iid, max(5, min(50, (int) ($in['budget'] ?? 45))));
        return ['ok' => true, 'run' => $run] + oaPnlStatus($iid);
    }
    if ($op !== 'handoff') return ['ok' => false, 'error' => 'Unknown op.'];
    $fp = (string) ($in['fp'] ?? ''); $at = (int) ($in['at'] ?? 0); $by = mb_substr(trim((string) ($in['by'] ?? '')), 0, 80);
    if (!preg_match('/^[0-9a-f]{64}$/D', $fp) || $at <= 0) return ['ok' => false, 'error' => 'The handoff is missing its approval.'];
    if (!in_array($by, OA_PNL_APPROVERS, true)) return ['ok' => false, 'error' => 'A Peak newsletter goes only on Matthew\'s, Cammie\'s or Tyler\'s own approval. Nothing was sent.'];
    if ($bl = oaPnlBlockers($W)) return ['ok' => false, 'error' => 'Peak\'s sender is not on, so nothing was sent: ' . $bl[0]];
    $is = oaPnlClean($in); if ($is['subject'] === '' || $is['body'] === '') return ['ok' => false, 'error' => 'The newsletter needs a subject and a body.'];
    $cand = $is + ['id' => $iid, 'post' => $post, 'tv' => 1, 'approved' => ['for' => $at, 'by' => $by, 'at' => obNow(), 'fp' => $fp]];
    if (($why = oaPnlCheck($cand)) !== null) return ['ok' => false, 'error' => 'Posts does not stand behind it: ' . $why . '. Nothing was sent.'];
    $x = oaPnlIssue($iid); $was = 'new';
    if ($x && is_array($x['sent'] ?? null)) {
        /* once only: an issue that started sending keeps its words and its list; approved again with the same words it goes on to those not reached */
        if ((string) ($x['list'] ?? 'everyone') !== $cand['list']) return ['ok' => false, 'error' => 'This newsletter already started going out to another list, so it cannot change now. Make a new newsletter in Posts.'];
        foreach (['subject', 'pre', 'body', 'mode'] as $k) if ((string) ($x[$k] ?? '') !== $cand[$k]) return ['ok' => false, 'error' => 'This newsletter already started going out with other words, so it cannot change now. Make a new newsletter in Posts.'];
        $x['approved'] = $cand['approved']; unset($x['held']); $was = 'sending'; $is = $x;
    } else {
        $aud = oaPnlAudience($W, true, $cand['list']);
        if (!empty($aud['notReady'])) return ['ok' => false, 'error' => 'The audience "' . (OA_PNL_AUDS[$cand['list']] ?? $cand['list']) . '" is not ready: Matthew has not picked its tiers. Nothing was sent.'];
        $is = $cand + ['by' => 'Posts', 'at' => obNow(), 'sent' => ['start' => obNow(), 'queue' => $aud['ids'], 'n' => 0, 'ok' => 0, 'bad' => 0, 'done' => false]];
    }
    if (!oaPnlSave($is)) return ['ok' => false, 'error' => 'Could not keep the newsletter in Outbox. Nothing was sent.'];
    oaLog((string) $W['id'], ['by' => 'Posts (' . $by . ')', 'what' => 'newsletter handed over from Posts: ' . $iid . ' (' . count((array) $is['sent']['queue']) . ' people)']);
    $run = oaPnlSweep($W, $iid, max(5, min(50, (int) ($in['budget'] ?? 45))));
    return ['ok' => true, 'handed' => $was, 'run' => $run, 'recipients' => count((array) $is['sent']['queue'])] + oaPnlStatus($iid);
}
