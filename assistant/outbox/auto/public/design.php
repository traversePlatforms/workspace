<?php
declare(strict_types=1);
/* Outbox automations: FULL DESIGN emails (7 Dec 2026, Matthew: "give outbox the ability for full design").
 * An email is Light (the layout in render.php, unchanged) or Full design: a 600 px card built from richer blocks (hero image, colour band,
 * offer tile, two columns, plan cards, big button, custom HTML) plus the light blocks. The version carries the choice:
 *   {design: "full", logo: bool (the brand logo row at the top), text: "" (an edited plain-text copy; empty = made from the blocks)}.
 * A version without design is Light, so every existing email renders exactly as before (tests/light-golden.php).
 * Merge fields work as in Light. The footer (name, postal address, phone, unsubscribe) and the List-Unsubscribe headers are added by
 * oaMessage for both designs, outside the blocks, so no block can remove them.
 * Custom HTML is sanitized on save AND when the email is built: a whitelist of tags and attributes; script, style, iframe, form and the like
 * are removed with their contents; on* attributes, javascript:/data: URLs and dangerous CSS are dropped; at most OA_HTML_MAX bytes. */
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const OA_BLOCKS_FULL = ['hero', 'band', 'offer', 'cols', 'plans', 'bigbutton', 'html'];
const OA_HTML_MAX = 102400;   /* custom HTML, bytes (Gmail clips a whole email at about 102 KB) */
const OA_SAFE_TAGS = ['table', 'tbody', 'thead', 'tfoot', 'tr', 'td', 'th', 'caption', 'col', 'colgroup', 'div', 'span', 'p', 'a', 'img', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'small', 'big', 'sup', 'sub', 'ul', 'ol', 'li', 'center', 'font', 'blockquote', 'section', 'header', 'footer', 'article', 'main', 'figure', 'figcaption', 'pre', 'code'];
/* removed together with everything inside them */
const OA_DROP_TAGS = ['script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'form', 'input', 'button', 'textarea', 'select', 'option', 'optgroup', 'label', 'fieldset',
    'link', 'meta', 'base', 'svg', 'math', 'noscript', 'template', 'video', 'audio', 'source', 'track', 'canvas', 'title', 'head', 'xml', 'param', 'portal', 'dialog', 'marquee'];
const OA_SAFE_ATTRS = ['style', 'class', 'align', 'valign', 'width', 'height', 'bgcolor', 'border', 'cellpadding', 'cellspacing', 'role', 'href', 'src', 'alt', 'title', 'colspan', 'rowspan',
    'dir', 'lang', 'color', 'face', 'size', 'target', 'aria-label', 'aria-hidden', 'nowrap'];
const OA_VOID = ['br', 'hr', 'img', 'col'];
/** the brand colours a band, tile or button can take (or a #hex of its own) */
const OA_SWATCH = ['heading' => 'Heading colour', 'button' => 'Button colour', 'accent' => 'Accent colour', 'bg' => 'Page background', 'white' => 'White'];

/** a link is kept only if it is https, http, mailto or tel, a [placeholder] or a #fragment. Anything else (javascript:, data:, vbscript:, a bare
 *  path, a {merge} at the start) is dropped. $img: images take https or http only. */
function oaSafeUrl(string $u, bool $img = false): ?string {
    $u = trim($u); $k = strtolower((string) preg_replace('/[\x00-\x20\x7f]+/', '', $u));
    if ($k === '') return null;
    if (str_starts_with($k, '[')) return $u;
    if (!$img && str_starts_with($k, '#')) return $u;
    if (preg_match('#^https?://#', $k)) return $u;
    if (!$img && preg_match('#^(mailto|tel):#', $k)) return $u;
    return null;
}
/** inline CSS: every declaration that could run code or fetch something (expression(), url(), behavior, -moz-binding, @import, escapes) is dropped */
function oaSafeStyle(string $s): string {
    $o = [];
    foreach (explode(';', str_replace(["\r", "\n"], ' ', $s)) as $d) {
        $d = trim($d); if ($d === '' || !str_contains($d, ':')) continue;
        if (preg_match('/expression|javascript|vbscript|url\s*\(|behavior|binding|@import|\\\\|<|>|&#|position\s*:\s*fixed/i', $d)) continue;
        $o[] = $d;
    }
    return implode(';', $o);
}
/**
 * Sanitize pasted HTML. Returns ['html' => safe markup, 'text' => a plain-text reading of it, 'cut' => what was removed (counts by kind)].
 * Merge fields ({first_name}) survive untouched in text and in attribute values (filled later, escaped).
 */
function oaSanitizeHtml(string $h): array {
    $cut = [];
    $h = substr($h, 0, OA_HTML_MAX);
    if (preg_match('#<body\b[^>]*>(.*)</body>#is', $h, $m)) $h = $m[1];   /* a whole document pasted: its body */
    $d = new DOMDocument('1.0', 'UTF-8');
    $prev = libxml_use_internal_errors(true);
    $d->loadHTML('<?xml encoding="UTF-8"?><html><body><div id="oa-root">' . $h . '</div></body></html>', LIBXML_NONET | LIBXML_COMPACT);
    libxml_clear_errors(); libxml_use_internal_errors($prev);
    $root = $d->getElementById('oa-root');
    $txt = '';
    $html = $root ? oaSanKids($root, $cut, $txt) : '';
    $t = preg_replace('/[ \t]+/u', ' ', str_replace("\u{00a0}", ' ', $txt));
    $t = implode("\n", array_map('trim', explode("\n", (string) $t)));
    $t = trim((string) preg_replace("/\n{3,}/", "\n\n", $t));
    return ['html' => $html, 'text' => $t, 'cut' => $cut];
}
function oaSanKids(DOMNode $n, array &$cut, string &$txt): string { $o = ''; foreach ($n->childNodes as $c) $o .= oaSanNode($c, $cut, $txt); return $o; }
function oaSanNode(DOMNode $n, array &$cut, string &$txt): string {
    if ($n instanceof DOMText && !($n instanceof DOMCdataSection)) { $txt .= preg_replace('/\s+/u', ' ', $n->data); return htmlspecialchars($n->data, ENT_NOQUOTES | ENT_SUBSTITUTE | ENT_HTML5, 'UTF-8'); }
    if (!($n instanceof DOMElement)) { if ($n instanceof DOMComment) $cut['comment'] = ($cut['comment'] ?? 0) + 1; return ''; }
    $tag = strtolower($n->tagName);
    if (in_array($tag, OA_DROP_TAGS, true)) { $cut[$tag] = ($cut[$tag] ?? 0) + 1; return ''; }
    $block = in_array($tag, ['p', 'div', 'table', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ul', 'ol', 'blockquote', 'center', 'section', 'header', 'footer', 'article', 'main', 'figure', 'pre', 'hr'], true);
    if ($tag === 'br') $txt .= "\n"; elseif ($block) $txt .= "\n\n"; elseif ($tag === 'td' || $tag === 'th') $txt .= "\n";
    if (!in_array($tag, OA_SAFE_TAGS, true)) { $cut[$tag] = ($cut[$tag] ?? 0) + 1; $in = oaSanKids($n, $cut, $txt); if ($block) $txt .= "\n\n"; return $in; }   /* unknown tag: keep what is inside */
    $at = '';
    foreach ($n->attributes as $a) {
        $k = strtolower($a->nodeName); $val = (string) $a->nodeValue;
        if (!in_array($k, OA_SAFE_ATTRS, true)) { $cut[str_starts_with($k, 'on') ? 'on* attribute' : 'attribute ' . $k] = ($cut[str_starts_with($k, 'on') ? 'on* attribute' : 'attribute ' . $k] ?? 0) + 1; continue; }
        if ($k === 'href' || $k === 'src') { $s = oaSafeUrl($val, $k === 'src'); if ($s === null) { $cut['unsafe ' . $k] = ($cut['unsafe ' . $k] ?? 0) + 1; continue; } $val = $s; }
        if ($k === 'style') { $s = oaSafeStyle($val); if ($s !== trim($val, " ;")) $cut['style part'] = ($cut['style part'] ?? 0) + 1; if ($s === '') continue; $val = $s; }
        if ($k === 'target' && $val !== '_blank') continue;
        $at .= ' ' . $k . '="' . htmlspecialchars($val, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML401, 'UTF-8') . '"';
    }
    if ($tag === 'img' && !preg_match('/ src="/', $at)) { $cut['img without a safe src'] = ($cut['img without a safe src'] ?? 0) + 1; return ''; }
    if (in_array($tag, OA_VOID, true)) return '<' . $tag . $at . '>';
    $t0 = strlen($txt); $in = oaSanKids($n, $cut, $txt);
    if ($tag === 'a') { $href = $n->getAttribute('href'); $lab = trim(substr($txt, $t0)); if (oaSafeUrl($href) !== null && !str_starts_with(trim($href), '#') && $lab !== '' && $lab !== trim($href)) $txt .= ': ' . trim($href); }
    if ($block) $txt .= "\n\n";
    return '<' . $tag . $at . '>' . $in . '</' . $tag . '>';
}
/** merge fields inside HTML: the values are escaped (a name like <b> stays text) */
function oaMergeHtml(string $html, array $vals, array $fb): string {
    $e = fn($x) => htmlspecialchars((string) $x, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML401, 'UTF-8');
    return oaMergeText($html, array_map($e, $vals), array_map($e, $fb));
}
/** a swatch name or a #hex -> a #hex */
function oaSwatch(array $C, string $c, string $def): string {
    if (oaHex($c)) return $c; if ($c === 'white') return '#ffffff';
    return isset($C[$c]) && oaHex((string) $C[$c]) ? (string) $C[$c] : (string) $C[$def];
}
/** the text colour for a background: white, or the brand's heading colour, whichever reads better */
function oaInk(array $C, string $bg): string { $h = oaHex((string) $C['heading']) ? (string) $C['heading'] : '#111827'; return oaContrast('#ffffff', $bg) >= oaContrast($h, $bg) ? '#ffffff' : $h; }

/**
 * The whole full-design document and its plain-text copy. $logo and $foot are the same pieces the light layout uses.
 * Returns [html, text].
 */
function oaFullDoc(array $W, array $v, array $vals, array $fb, string $assetBase, string $logo, string $foot, string $subject, string $pre, string $unsub): array {
    $E = fn(string $x): string => htmlspecialchars($x, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML401, 'UTF-8');   /* &#039;, not &apos; (older Outlook) */
    $B = $W['brand']; $C = $B['colors']; $name = oaPublicName($W); $addr = trim((string) $W['address']);
    $M = fn(string $t) => oaMergeText($t, $vals, $fb);
    $fontB = $E($B['fontBody']) . ', Arial, Helvetica, sans-serif'; $fontH = $E($B['fontHeading']) . ', Arial, Helvetica, sans-serif';
    $img = fn(string $s) => preg_match('#^https://#', $s) ? $s : $assetBase . rawurlencode($s);
    $row = fn(string $in, string $pad = '0 32px', string $extra = '') => '<tr><td' . $extra . ' style="padding:' . $pad . '">' . $in . '</td></tr>';
    $paras = fn(string $t, string $css) => implode('', array_map(fn($p) => '<p style="' . $css . '">' . nl2br($E($p), false) . '</p>', oaParas($t)));
    $html = ''; $text = [];
    foreach ((array) $v['blocks'] as $b) {
        $t = (string) ($b['t'] ?? '');
        if ($t === 'text') {
            $val = $M((string) ($b['v'] ?? ''));
            if (!empty($b['h'])) { $html .= $row('<h1 style="margin:0 0 16px;font:800 26px/1.2 ' . $fontH . ';color:' . $E($C['heading']) . '">' . $E($val) . '</h1>', '8px 32px 0'); $text[] = mb_strtoupper($val); }
            else { $html .= $row($paras($val, 'margin:0 0 14px;font:16px/1.6 ' . $fontB . ';color:' . $E($C['text'])), '0 32px'); foreach (oaParas($val) as $p) $text[] = $p; }
        } elseif ($t === 'image' && trim((string) ($b['src'] ?? '')) !== '') {
            $html .= $row('<img src="' . $E($img((string) $b['src'])) . '" alt="' . $E((string) ($b['alt'] ?? '')) . '" width="536" style="display:block;width:100%;max-width:536px;height:auto;border:0;border-radius:8px;margin:0 0 16px">');
        } elseif ($t === 'button' && trim((string) ($b['label'] ?? '')) !== '') {
            $lab = $M((string) $b['label']); $href = trim((string) ($b['link'] ?? ''));
            $html .= $row('<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px"><tr><td style="border-radius:8px;background:' . $E($C['button']) . '"><a href="' . $E($href) . '" style="display:inline-block;padding:13px 22px;font:700 16px/1 ' . $fontB . ';color:' . $E($C['buttonText']) . ';text-decoration:none;border-radius:8px">' . $E($lab) . '</a></td></tr></table>');
            $text[] = $lab . ': ' . $href;
        } elseif ($t === 'divider') { $html .= $row('<hr style="border:0;border-top:1px solid #e5e7eb;margin:20px 0">'); $text[] = '----'; }
        elseif ($t === 'spacer') { $h = max(8, min(64, (int) ($b['size'] ?? 24))); $html .= '<tr><td style="height:' . $h . 'px;line-height:' . $h . 'px;font-size:1px">&nbsp;</td></tr>'; }
        elseif ($t === 'hero' && trim((string) ($b['src'] ?? '')) !== '') {
            $im = '<img src="' . $E($img((string) $b['src'])) . '" alt="' . $E($M((string) ($b['alt'] ?? ''))) . '" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0">';
            $lk = trim((string) ($b['link'] ?? ''));
            $html .= $row($lk !== '' ? '<a href="' . $E($lk) . '" style="text-decoration:none">' . $im . '</a>' : $im, '0', ' class="oa-hero"');
            if ($lk !== '') $text[] = $M((string) ($b['alt'] ?? '')) . ': ' . $lk;
        } elseif ($t === 'band') {
            $bg = oaSwatch($C, (string) ($b['c'] ?? 'heading'), 'heading'); $ink = oaInk($C, $bg); $al = ($b['align'] ?? 'center') === 'left' ? 'left' : 'center';
            $k = trim($M((string) ($b['kicker'] ?? ''))); $h = trim($M((string) ($b['h'] ?? ''))); $body = $M((string) ($b['v'] ?? ''));
            $in = ($k !== '' ? '<p style="margin:0 0 8px;font:700 13px/1.2 ' . $fontB . ';letter-spacing:2px;text-transform:uppercase;color:' . $ink . '">' . $E($k) . '</p>' : '')
                . ($h !== '' ? '<h2 style="margin:0;font:800 30px/1.15 ' . $fontH . ';color:' . $ink . '">' . $E($h) . '</h2>' : '')
                . $paras($body, 'margin:12px 0 0;font:17px/1.5 ' . $fontB . ';color:' . $ink);
            $html .= '<tr><td align="' . $al . '" style="background:' . $E($bg) . ';padding:30px 32px;text-align:' . $al . '">' . $in . '</td></tr>';
            if ($k !== '') $text[] = mb_strtoupper($k); if ($h !== '') $text[] = mb_strtoupper($h); foreach (oaParas($body) as $p) $text[] = $p;
        } elseif ($t === 'offer') {
            $bg = oaSwatch($C, (string) ($b['c'] ?? 'button'), 'button'); $ink = oaInk($C, $bg);
            $big = trim($M((string) ($b['big'] ?? ''))); $h = trim($M((string) ($b['h'] ?? ''))); $sm = trim($M((string) ($b['small'] ?? '')));
            $html .= $row('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:' . $E($bg) . ';border-radius:12px;padding:26px 20px;text-align:center">'
                . ($big !== '' ? '<p style="margin:0;font:900 44px/1.05 ' . $fontH . ';color:' . $ink . '">' . $E($big) . '</p>' : '')
                . ($h !== '' ? '<p style="margin:10px 0 0;font:700 18px/1.35 ' . $fontB . ';color:' . $ink . '">' . nl2br($E($h), false) . '</p>' : '')
                . ($sm !== '' ? '<p style="margin:8px 0 0;font:13px/1.45 ' . $fontB . ';color:' . $ink . '">' . nl2br($E($sm), false) . '</p>' : '')
                . '</td></tr></table>', '8px 32px 22px');
            $text[] = trim(implode("\n", array_filter([$big, $h, $sm], fn($x) => $x !== '')));
        } elseif ($t === 'cols') {
            $cells = ''; $tx = [];
            foreach (array_slice((array) ($b['items'] ?? []), 0, 2) as $it) {
                $lk = trim((string) ($it['link'] ?? '')); $h = trim($M((string) ($it['h'] ?? ''))); $body = $M((string) ($it['v'] ?? '')); $lab = trim($M((string) ($it['label'] ?? '')));
                $im = trim((string) ($it['src'] ?? '')) !== '' ? '<img src="' . $E($img((string) $it['src'])) . '" alt="' . $E($M((string) ($it['alt'] ?? ''))) . '" width="260" style="display:block;width:100%;max-width:260px;height:auto;border:0;border-radius:8px">' : '';
                if ($im !== '' && $lk !== '') $im = '<a href="' . $E($lk) . '" style="text-decoration:none">' . $im . '</a>';
                $cells .= '<td class="col" width="50%" valign="top" style="width:50%;padding:0 8px 22px;vertical-align:top">' . $im
                    . ($h !== '' ? '<p style="margin:10px 0 4px;font:800 17px/1.3 ' . $fontH . ';color:' . $E($C['heading']) . '">' . $E($h) . '</p>' : '')
                    . $paras($body, 'margin:0 0 6px;font:14px/1.5 ' . $fontB . ';color:' . $E($C['text']))
                    . ($lab !== '' && $lk !== '' ? '<a href="' . $E($lk) . '" style="font:700 14px/1.4 ' . $fontB . ';color:' . $E($C['heading']) . ';text-decoration:underline">' . $E($lab) . ' &rarr;</a>' : '') . '</td>';
                $tx[] = trim(($h !== '' ? $h . ': ' : '') . implode(' ', oaParas($body)) . ($lab !== '' && $lk !== '' ? "\n" . $lab . ': ' . $lk : ''));
            }
            $html .= $row('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' . $cells . '</tr></table>', '6px 24px 4px');
            foreach ($tx as $x) if ($x !== '') $text[] = $x;
        } elseif ($t === 'plans') {
            $items = array_slice((array) ($b['items'] ?? []), 0, 3); $n = max(1, count($items)); $w = (int) floor(100 / $n); $cells = '';
            foreach ($items as $it) {
                $nm = trim($M((string) ($it['name'] ?? ''))); $pr = trim($M((string) ($it['price'] ?? ''))); $per = trim($M((string) ($it['per'] ?? '')));
                $feat = array_values(array_filter(array_map('trim', explode("\n", $M((string) ($it['v'] ?? '')))), fn($x) => $x !== ''));
                $lab = trim($M((string) ($it['label'] ?? ''))); $lk = trim((string) ($it['link'] ?? ''));
                $cells .= '<td class="col" width="' . $w . '%" valign="top" style="width:' . $w . '%;padding:0 6px 14px;vertical-align:top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border:2px solid ' . $E($C['heading']) . ';border-radius:12px;padding:18px 16px;text-align:center">'
                    . '<p style="margin:0;font:800 16px/1.3 ' . $fontH . ';color:' . $E($C['heading']) . '">' . $E($nm) . '</p>'
                    . ($pr !== '' ? '<p style="margin:8px 0 0;font:900 30px/1.1 ' . $fontH . ';color:' . $E($C['heading']) . '">' . $E($pr) . ($per !== '' ? '<span style="font:600 14px ' . $fontB . ';color:' . $E($C['text']) . '"> ' . $E($per) . '</span>' : '') . '</p>' : '')
                    . implode('', array_map(fn($f) => '<p style="margin:8px 0 0;font:14px/1.4 ' . $fontB . ';color:' . $E($C['text']) . '">' . $E($f) . '</p>', $feat))
                    . ($lab !== '' && $lk !== '' ? '<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:14px auto 0"><tr><td style="border-radius:8px;background:' . $E($C['button']) . '"><a href="' . $E($lk) . '" style="display:inline-block;padding:10px 18px;font:700 14px/1 ' . $fontB . ';color:' . $E($C['buttonText']) . ';text-decoration:none;border-radius:8px">' . $E($lab) . '</a></td></tr></table>' : '')
                    . '</td></tr></table></td>';
                $text[] = trim($nm . ($pr !== '' ? ': ' . $pr . ($per !== '' ? ' ' . $per : '') : '') . ($feat ? "\n- " . implode("\n- ", $feat) : '') . ($lab !== '' && $lk !== '' ? "\n" . $lab . ': ' . $lk : ''));
            }
            $html .= $row('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' . $cells . '</tr></table>', '8px 26px 8px');
        } elseif ($t === 'bigbutton' && trim((string) ($b['label'] ?? '')) !== '') {
            $bg = oaSwatch($C, (string) ($b['c'] ?? 'button'), 'button'); $ink = $bg === (string) $C['button'] ? (string) $C['buttonText'] : oaInk($C, $bg);
            $lab = $M((string) $b['label']); $href = trim((string) ($b['link'] ?? ''));
            $html .= $row('<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:8px auto 4px"><tr><td align="center" style="border-radius:10px;background:' . $E($bg) . '"><a href="' . $E($href) . '" style="display:inline-block;padding:17px 34px;font:800 18px/1 ' . $fontB . ';color:' . $E($ink) . ';text-decoration:none;border-radius:10px;letter-spacing:.3px">' . $E($lab) . '</a></td></tr></table>', '10px 32px 22px', ' align="center"');
            $text[] = $lab . ': ' . $href;
        } elseif ($t === 'html' && trim((string) ($b['html'] ?? '')) !== '') {
            $s = oaSanitizeHtml((string) $b['html']);   /* again at build time: whatever is stored, only safe markup goes out */
            $html .= '<tr><td style="padding:0">' . oaMergeHtml($s['html'], $vals, $fb) . '</td></tr>';
            if ($s['text'] !== '') $text[] = $M($s['text']);
        }
    }
    $B = $W['brand'];
    $own = trim((string) ($v['text'] ?? ''));
    $body = $own !== '' ? $M($own) : implode("\n\n", $text);
    $txt = $body . "\n\n--\n" . (trim((string) $B['tagline']) !== '' ? $B['tagline'] . "\n" : '') . $name . ($addr !== '' ? "\n" . $addr : '') . ((string) $W['phone'] !== '' ? "\n" . $W['phone'] : '') . "\nUnsubscribe: " . $unsub . "\n";
    $doc = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>' . $E($subject) . '</title>'
        . '<style>@media only screen and (max-width:620px){.col{display:block!important;width:100%!important;max-width:100%!important;box-sizing:border-box}.col img{max-width:100%!important}h1,h2{font-size:26px!important}}</style></head>'
        . '<body style="margin:0;padding:0;background:' . $E($C['bg']) . '">'
        . ($pre !== '' ? '<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">' . $E($pre) . str_repeat('&#847;&zwnj;&nbsp;', 30) . '</div>' : '')
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' . $E($C['bg']) . '"><tr><td align="center" style="padding:24px 12px">'
        . '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden">'
        . (($v['logo'] ?? true) !== false ? '<tr><td style="padding:28px 32px 4px">' . $logo . '</td></tr>' : '')
        . $html . '<tr><td style="height:16px;line-height:16px;font-size:1px">&nbsp;</td></tr></table>'
        . (trim((string) $B['tagline']) !== '' ? '<p style="margin:16px 0 0;font:600 13px ' . $fontB . ';color:' . $E($C['heading']) . '">' . $E((string) $B['tagline']) . '</p>' : '')
        . '<div style="max-width:600px;margin:14px auto 0;font:12px/1.5 Arial, Helvetica, sans-serif;color:#6b7280">' . $foot . '</div>'
        . '</td></tr></table></body></html>';
    return [$doc, $txt];
}

/* ---- the editor's side: cleaning what the page sends, and the plain text of a version */
/** one block from the page, cleaned (or an error string). $full: the email is full design (light emails keep only light blocks). */
function oaCleanBlock(array $b, bool $full) {
    $t = (string) ($b['t'] ?? ''); $s = fn($k, $n) => mb_substr((string) ($b[$k] ?? ''), 0, $n);
    $link = function ($v, string $what) { $v = mb_substr(trim((string) $v), 0, 600); if ($v !== '' && !str_starts_with($v, '[') && !preg_match('#^(https?://|mailto:|tel:)#i', $v)) return $what . ' must start with https://, mailto: or tel: (or be a [placeholder]).'; return $v; };
    $src = function ($v) { $v = mb_substr(trim((string) $v), 0, 600); return preg_match('#^https://#i', $v) ? $v : basename($v); };
    $col = fn($v, $d) => oaHex((string) $v) || isset(OA_SWATCH[(string) $v]) ? (string) $v : $d;
    if (!in_array($t, OA_BLOCKS_FULL, true)) return null;   /* the light five are cleaned by api.php as before */
    if (!$full) return null;
    $x = ['t' => $t];
    if ($t === 'hero') { $x['src'] = $src($b['src'] ?? ''); $x['alt'] = $s('alt', 200); $l = $link($b['link'] ?? '', 'The hero link'); if (str_contains($l, ' must ')) return $l; $x['link'] = $l; }
    if ($t === 'band') { $x['c'] = $col($b['c'] ?? '', 'heading'); $x['kicker'] = $s('kicker', 80); $x['h'] = $s('h', 200); $x['v'] = $s('v', 2000); $x['align'] = ($b['align'] ?? '') === 'left' ? 'left' : 'center'; }
    if ($t === 'offer') { $x['c'] = $col($b['c'] ?? '', 'button'); $x['big'] = $s('big', 40); $x['h'] = $s('h', 200); $x['small'] = $s('small', 400); }
    if ($t === 'bigbutton') { $x['c'] = $col($b['c'] ?? '', 'button'); $x['label'] = $s('label', 80); $l = $link($b['link'] ?? '', 'A button link'); if (str_contains($l, ' must ')) return $l; $x['link'] = $l; }
    if ($t === 'cols' || $t === 'plans') {
        $x['items'] = [];
        foreach (array_slice((array) ($b['items'] ?? []), 0, $t === 'cols' ? 2 : 3) as $it) {
            $it = (array) $it; $l = $link($it['link'] ?? '', 'A link'); if (str_contains($l, ' must ')) return $l;
            $x['items'][] = $t === 'cols'
                ? ['src' => $src($it['src'] ?? ''), 'alt' => mb_substr((string) ($it['alt'] ?? ''), 0, 200), 'h' => mb_substr((string) ($it['h'] ?? ''), 0, 120), 'v' => mb_substr((string) ($it['v'] ?? ''), 0, 800), 'label' => mb_substr((string) ($it['label'] ?? ''), 0, 60), 'link' => $l]
                : ['name' => mb_substr((string) ($it['name'] ?? ''), 0, 60), 'price' => mb_substr((string) ($it['price'] ?? ''), 0, 30), 'per' => mb_substr((string) ($it['per'] ?? ''), 0, 30), 'v' => mb_substr((string) ($it['v'] ?? ''), 0, 600), 'label' => mb_substr((string) ($it['label'] ?? ''), 0, 60), 'link' => $l];
        }
    }
    if ($t === 'html') { $raw = (string) ($b['html'] ?? ''); if (strlen($raw) > OA_HTML_MAX) return 'The custom HTML is ' . round(strlen($raw) / 1024) . ' KB; the most is ' . (OA_HTML_MAX / 1024) . ' KB.'; $x['html'] = oaSanitizeHtml($raw)['html']; }
    return $x;
}
/** the design fields of a version from the page: [] for Light (so a light version looks exactly as before), else design, logo, text */
function oaCleanDesign(array $B): array {
    if (($B['design'] ?? '') !== 'full') return [];
    return ['design' => 'full', 'logo' => ($B['logo'] ?? true) !== false, 'text' => mb_substr(str_replace("\r", '', trim((string) ($B['text'] ?? ''))), 0, 20000)];
}
/** every word a block carries (for the [bracket], merge-field and DRAFT checks): for a light block exactly v, label, link and alt as before */
function oaBlockWords(array $b): array {
    if (!in_array((string) ($b['t'] ?? ''), OA_BLOCKS_FULL, true)) return array_map('strval', array_filter([$b['v'] ?? '', $b['label'] ?? '', $b['link'] ?? '', $b['alt'] ?? ''], 'is_string'));
    $o = []; array_walk_recursive($b, function ($v, $k) use (&$o) { if (is_string($v) && !in_array($k, ['t', 'src', 'c', 'align'], true)) $o[] = $v; }); return $o;
}
/** approval blockers that only full design has: alt text on every image */
function oaDesignBlockers(array $v, string $label): array {
    if (($v['design'] ?? '') !== 'full') return [];
    $o = [];
    foreach ((array) $v['blocks'] as $b) {
        if (($b['t'] ?? '') === 'hero' && trim((string) ($b['src'] ?? '')) !== '' && trim((string) ($b['alt'] ?? '')) === '') $o[] = $label . ': the hero image has no alt text.';
        if (($b['t'] ?? '') === 'cols') foreach ((array) ($b['items'] ?? []) as $it) if (trim((string) ($it['src'] ?? '')) !== '' && trim((string) ($it['alt'] ?? '')) === '') { $o[] = $label . ': a column image has no alt text.'; break; }
    }
    return $o;
}

/* ---- loading a finished design (a draft file) into an automation's email: php cli.php design <ws> <automation> <step no.> <file.html> [file.txt] */
/** the first 600-wide card table of a finished email (its rows, without the draft's own footer), or the whole body when there is none */
function oaDesignCard(string $h): string {
    $p = stripos($h, '<table role="presentation" width="600"'); if ($p === false) { return preg_match('#<body\b[^>]*>(.*)</body>#is', $h, $m) ? $m[1] : $h; }
    $depth = 0; $i = $p;
    while (preg_match('#<(/?)table\b#i', $h, $m, PREG_OFFSET_CAPTURE, $i)) {
        $at = (int) $m[0][1]; $depth += $m[1][0] === '/' ? -1 : 1; $i = $at + 6;
        if ($depth === 0) { $e = strpos($h, '>', $at); return substr($h, $p, ($e === false ? strlen($h) : $e + 1) - $p); }
    }
    return substr($h, $p);
}
/** adds a new full-design version to one email of an automation. Draft and Shadow stay as they are; anything sent for approval goes back to Shadow. */
function oaLoadDesign(string $ws, string $aid, int $si, string $html, string $txt, string $by, string $note): array {
    $W = oaWs($ws); if (!$W) return ['error' => 'no such workspace'];
    $A = array_map('oaAutoDefaults', oaAutos($ws)); $i = oaAutoFind($A, $aid); if ($i === null) return ['error' => 'no such automation'];
    if (!isset($A[$i]['steps'][$si])) return ['error' => 'no such email'];
    if (($A[$i]['state'] ?? '') === 'Live') return ['error' => 'refused: the automation is Live'];
    if (strlen($html) > 4 * OA_HTML_MAX) return ['error' => 'the file is too big'];
    $card = oaDesignCard($html);
    $blk = oaCleanBlock(['t' => 'html', 'html' => $card], true); if (!is_array($blk)) return ['error' => (string) ($blk ?? 'not HTML')];
    $subject = preg_match('#<title>(.*?)</title>#is', $html, $m) ? trim(html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8')) : '';
    $pre = preg_match('#<div style="display:none[^"]*">(.*?)</div>#is', $html, $m) ? trim(str_replace(["\u{034f}", "\u{200c}", "\u{00a0}"], '', html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'))) : '';
    $text = trim((string) preg_replace("/\n--\n.*$/s", '', str_replace("\r", '', $txt)));   /* the draft's own footer goes: Outbox adds the real one */
    $st = &$A[$i]['steps'][$si]; $cur = oaStepCur($st);
    $v = ['v' => (int) $cur['v'] + 1, 'at' => obNow(), 'by' => $by, 'subject' => mb_substr($subject !== '' ? $subject : (string) $cur['subject'], 0, 300), 'pre' => mb_substr($pre !== '' ? $pre : (string) $cur['pre'], 0, 300),
        'blocks' => [$blk], 'design' => 'full', 'logo' => false, 'text' => mb_substr($text, 0, 20000), 'note' => mb_substr($note, 0, 200)];
    $st['versions'][] = $v; $label = (string) $st['label']; unset($st);
    $what = 'loaded a full-design version of "' . $label . '" (version ' . $v['v'] . ')';
    if (in_array($A[$i]['state'], ['Awaiting approval', 'Approved'], true)) { $A[$i]['state'] = 'Shadow'; $A[$i]['sentForApproval'] = null; $what .= ': back to Shadow, it needs approving again'; }
    $A[$i]['hist'][] = ['at' => obNow(), 'by' => $by, 'what' => $what, 'ap' => false]; $A[$i]['updated'] = obNow();
    if (!oaAutosSave($ws, $A)) return ['error' => 'could not save'];
    oaLog($ws, ['by' => $by, 'what' => 'words saved (full design loaded)', 'a' => $aid, 'v' => $v['v']]);
    return ['v' => $v['v'], 'state' => $A[$i]['state'], 'bytes' => strlen($blk['html']), 'subject' => $v['subject']];
}
