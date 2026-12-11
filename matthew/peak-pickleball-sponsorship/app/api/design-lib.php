<?php
/* Design studio, free designs (build 2026-12-10.10). Matthew, 10 Dec: "Make the design studio have the same ability to create content as the
   post calendar. Essentially it needs to do what the post calendar does but just for images that cammie can use to things like flyers print
   etc" and "any type of command I ask jarvis to do in the design studio it should be able to create content like the post calendar does."

   J.A.R.V.I.S. now writes a whole design as HTML and CSS (the way the two Peak Posts Christmas cards were hand-made), and this file keeps it
   safe and makes it printable. Pure functions only (no desk state), so desk-design.php, the tests and the cloud renderer's proof script all
   use the same code:
     dslSizes()            every output size: canvas in CSS pixels (print: 96 to the inch, plus 0.125 in bleed on each side)
     dslCleanHtml / Css    the sanitizer: an allowlist of tags, attributes and CSS; no script, no event handler, no iframe, form or link
                           out; a URL may only be one of our own tokens (photo:N, drive:N, logo:NAME, #id). Photo filters are dropped too
                           (filter, backdrop-filter, mix-blend-mode): a real photo is shown as it is, cropped and placed, never altered.
     dslDoc                the page the design is drawn in (the same base CSS as the editor's preview, DSL_BASE_CSS)
   Photos and logos stay ours: photo:N is the Nth photo of the design (an upload, already stripped of EXIF/GPS, or Peak's Drive copy),
   logo:NAME is one of Peak's Brand Kit files as supplied. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const DSL_DPI = 96;                 /* CSS pixels to the inch, for print sizes */
const DSL_BLEED_IN = 0.125;         /* print bleed on every side */
const DSL_SAFE_IN = 0.125;          /* the safe margin inside the trim (the editor's guide; never printed) */
const DSL_PRINT_DPI = 300;          /* the print PNG */
/* key => [name, width, height, print?]  social sizes in pixels, print sizes in inches (trim size) */
const DSL_SIZE_LIST = [
    'ig-square' => ['Instagram post', 1080, 1080, false], 'ig-portrait' => ['Instagram portrait', 1080, 1350, false], 'story' => ['Story / Reel', 1080, 1920, false],
    'fb' => ['Facebook post', 1200, 630, false], 'slide' => ['Screen slide', 1920, 1080, false],
    'letter' => ['Flyer, letter', 8.5, 11, true], 'tabloid' => ['Flyer, tabloid', 11, 17, true], 'poster' => ['Poster', 18, 24, true],
    'postcard' => ['Postcard', 6, 4, true], 'bizcard' => ['Business card', 3.5, 2, true],
];
const DSL_LOGOS = ['fit-white' => 'design/kit/logo-fit-white.png', 'fit-black' => 'design/kit/logo-fit-black.png', 'slogan-white' => 'design/kit/slogan-white.png',
    'swish-white' => 'design/kit/swish-white.png', 'swish-black' => 'design/kit/swish-black.png'];
/* family => [[file, style, weights]] (all SIL Open Font License; files in app/fonts/, served from our own server) */
const DSL_FONTS = [
    'Golos Text' => [['golos-text.woff2', 'normal', '400 900']], 'Inter' => [['inter.woff2', 'normal', '400 700']],
    'Montserrat' => [['montserrat.woff2', 'normal', '400 900']], 'Bebas Neue' => [['bebas-neue.woff2', 'normal', '400']],
    'Great Vibes' => [['great-vibes.woff2', 'normal', '400']],
    'Cormorant Garamond' => [['cormorant-garamond.woff2', 'normal', '400 700'], ['cormorant-garamond-italic.woff2', 'italic', '400 700']],
];
/* the base CSS of the page a design is drawn in: the editor's preview (design/index.html, DSL_BASE) is the same string */
const DSL_BASE_CSS = '*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff}body{width:{W}px;height:{H}px;overflow:hidden;-webkit-font-smoothing:antialiased;font-family:Inter,system-ui,sans-serif;color:#231F20}.dsl-canvas{position:relative;width:{W}px;height:{H}px;overflow:hidden;isolation:isolate}img{display:block;max-width:none}.dsl-canvas img.dsl-asset{object-fit:contain!important;object-position:center!important;transform:none!important;clip-path:none!important;-webkit-mask:none!important;mask:none!important;border-radius:0!important;opacity:1!important}@page{size:{W}px {H}px;margin:0}';
const DSL_HTML_MAX = 120000;
const DSL_CSS_MAX = 60000;
const DSL_PHOTOS_MAX = 8;

/** one size: canvas (CSS px, bleed included for print), bleed and safe margin (CSS px), the trim in inches, the export pixels */
function dslSize(string $k, int $cw = 1500, int $ch = 1000): ?array {
    if ($k === 'custom') { $w = max(200, min(6000, $cw)); $h = max(200, min(6000, $ch)); return ['key' => 'custom', 'name' => 'Custom', 'W' => $w, 'H' => $h, 'bleed' => 0, 'safe' => 0, 'print' => false, 'px' => [$w, $h], 'scale' => 1]; }
    $s = DSL_SIZE_LIST[$k] ?? null; if (!$s) return null;
    if (!$s[3]) return ['key' => $k, 'name' => $s[0], 'W' => $s[1], 'H' => $s[2], 'bleed' => 0, 'safe' => 0, 'print' => false, 'px' => [$s[1], $s[2]], 'scale' => 1];
    $b = (int) round(DSL_BLEED_IN * DSL_DPI); $W = (int) round($s[1] * DSL_DPI) + 2 * $b; $H = (int) round($s[2] * DSL_DPI) + 2 * $b; $k3 = DSL_PRINT_DPI / DSL_DPI;
    return ['key' => $k, 'name' => $s[0], 'W' => $W, 'H' => $H, 'bleed' => $b, 'safe' => (int) round(DSL_SAFE_IN * DSL_DPI), 'print' => true, 'trimIn' => [$s[1], $s[2]],
        'px' => [(int) round($W * $k3), (int) round($H * $k3)], 'scale' => $k3];
}
function dslSizes(): array { $o = []; foreach (array_keys(DSL_SIZE_LIST) as $k) $o[$k] = dslSize($k); return $o; }

/* ---- the sanitizer ---- */
const DSL_TAGS = ['div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'br', 'hr', 'img', 'strong', 'em', 'b', 'i', 'u', 's', 'small', 'sup', 'sub', 'ul', 'ol', 'li',
    'section', 'header', 'footer', 'main', 'article', 'aside', 'figure', 'figcaption', 'blockquote',
    /* drawn decorations only (lower case: the HTML parser here folds case; the browser puts SVG's own case back) */
    'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'pattern',
    'text', 'tspan', 'symbol', 'use', 'filter', 'fegaussianblur', 'feoffset', 'feflood', 'fecomposite', 'femerge', 'femergenode', 'fedropshadow', 'feblend', 'femorphology'];
const DSL_DROP_WITH_CONTENT = ['script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'form', 'input', 'button', 'select', 'textarea', 'option',
    'template', 'noscript', 'video', 'audio', 'source', 'track', 'canvas', 'foreignobject', 'image', 'link', 'meta', 'base', 'title', 'head', 'math', 'animate', 'animatemotion',
    'animatetransform', 'set', 'a', 'dialog', 'portal', 'xml', 'svg:script'];
const DSL_ATTRS = ['class', 'id', 'style', 'data-edit', 'aria-hidden', 'aria-label', 'role', 'alt', 'src', 'width', 'height', 'href', 'xlink:href',
    'viewbox', 'preserveaspectratio', 'xmlns', 'xmlns:xlink', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'dx', 'dy', 'fx', 'fy', 'fr', 'points',
    'fill', 'fill-opacity', 'fill-rule', 'clip-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity',
    'stroke-miterlimit', 'opacity', 'transform', 'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform', 'spreadmethod', 'patternunits',
    'patterncontentunits', 'patterntransform', 'clippathunits', 'maskunits', 'maskcontentunits', 'clip-path', 'mask', 'filter', 'filterunits', 'primitiveunits',
    'stddeviation', 'in', 'in2', 'result', 'operator', 'k1', 'k2', 'k3', 'k4', 'flood-color', 'flood-opacity', 'mode', 'radius', 'font-size', 'font-family', 'font-weight',
    'font-style', 'text-anchor', 'letter-spacing', 'dominant-baseline', 'alignment-baseline', 'textlength', 'lengthadjust', 'vector-effect', 'pathlength', 'visibility', 'display'];
const DSL_TOKEN = '(?:photo:\d{1,2}|drive:\d{1,2}|asset:\d{1,2}|logo:[a-z]+(?:-[a-z]+)?)';   /* asset:N (11 Dec): a Drive graphic J.A.R.V.I.S. picked, mapped to photo:N by the desk */

/** a CSS stylesheet (or a style attribute's declarations) with nothing that reaches out, runs or alters a photo */
function dslCleanCss(string $css): string {
    $css = mb_substr($css, 0, DSL_CSS_MAX);
    $css = preg_replace('#/\*.*?(\*/|$)#s', '', $css) ?? '';
    $css = str_replace(['\\', '<', "\0"], '', $css);
    $css = preg_replace('/@(import|charset|namespace)\b[^;{}]*;?/i', '', $css) ?? '';
    /* @font-face, @page, @media and the like: the whole block goes (the studio gives the fonts and the page) */
    for ($i = 0; $i < 20 && preg_match('/@(?!keyframes\b)[a-z-]+[^{};]*\{/i', $css, $m, PREG_OFFSET_CAPTURE); $i++) {
        $st = $m[0][1]; $p = $st + strlen($m[0][0]); $d = 1; $n = strlen($css);
        while ($p < $n && $d > 0) { if ($css[$p] === '{') $d++; elseif ($css[$p] === '}') $d--; $p++; }
        $css = substr($css, 0, $st) . substr($css, $p);
    }
    $css = preg_replace_callback('/url\(\s*([\'"]?)(.*?)\1\s*\)/is', function ($m) {
        $u = trim($m[2]); return preg_match('/^(' . DSL_TOKEN . '|#[A-Za-z][\w-]*)$/', $u) ? 'url("' . $u . '")' : 'none';
    }, $css) ?? '';
    $css = preg_replace('/(-webkit-)?image-set\s*\([^)]*\)|\bsrc\s*\(|expression\s*\(|javascript\s*:|vbscript\s*:|-moz-binding|\bbehavior\s*:/i', 'none', $css) ?? '';
    /* a real photo is never altered: no filters or blends anywhere */
    $css = preg_replace('/(?<=^|[;{\s])(?:-webkit-)?(?:backdrop-)?(?:filter|mix-blend-mode|background-blend-mode)\s*:[^;}]*;?/i', '', $css) ?? '';
    return trim($css);
}
/** the model's HTML, kept to the allowlist; returns the cleaned markup */
function dslCleanHtml(string $html): string {
    $html = mb_substr(str_replace("\0", '', $html), 0, DSL_HTML_MAX);
    /* the HTML parser here doesn't know SVG's self-closing tags (<path/> would swallow what follows): write them out as open + close */
    $html = preg_replace_callback('#<([a-zA-Z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+))?)*)\s*/>#', function ($m) {
        $t = strtolower($m[1]); return in_array($t, ['br', 'hr', 'img'], true) ? '<' . $m[1] . $m[2] . '>' : '<' . $m[1] . $m[2] . '></' . $m[1] . '>';
    }, $html) ?? '';
    $doc = new DOMDocument('1.0', 'UTF-8'); $prev = libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8"?><div id="dsl-root">' . $html . '</div>', LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NONET | LIBXML_COMPACT);
    libxml_clear_errors(); libxml_use_internal_errors($prev);
    $root = null; foreach ($doc->childNodes as $c) if ($c instanceof DOMElement) { $root = $c; break; }
    if (!$root) return '';
    dslWalk($root);
    $out = ''; foreach ($root->childNodes as $c) $out .= $doc->saveHTML($c);
    return trim($out);
}
function dslWalk(DOMElement $el): void {
    foreach (iterator_to_array($el->childNodes) as $c) {
        if ($c instanceof DOMElement) {
            $t = strtolower($c->tagName);
            if (in_array($t, DSL_DROP_WITH_CONTENT, true) || !preg_match('/^[a-z][a-z0-9-]*$/', $t)) { $el->removeChild($c); continue; }
            if (!in_array($t, DSL_TAGS, true)) {
                /* an unknown tag: its content stays (as text and allowed tags), the tag goes */
                dslWalk($c); while ($c->firstChild) $el->insertBefore($c->firstChild, $c); $el->removeChild($c); continue;
            }
            foreach (iterator_to_array($c->attributes) as $a) {
                $n = strtolower($a->nodeName); $v = (string) $a->nodeValue; $keep = in_array($n, DSL_ATTRS, true) && !str_starts_with($n, 'on');
                if ($keep && preg_match('/javascript:|vbscript:|data:|expression\s*\(|&#|\\\\/i', $v)) $keep = false;
                if ($keep && in_array($n, ['href', 'xlink:href'], true)) $keep = (bool) preg_match('/^#[A-Za-z][\w-]*$/', $v);
                if ($keep && $n === 'src') $keep = $t === 'img' && (bool) preg_match('/^' . DSL_TOKEN . '$/', $v);
                if ($keep && in_array($n, ['id', 'class'], true)) $keep = (bool) preg_match('/^[\w -]{1,200}$/', $v);
                if ($keep && $n === 'data-edit') $keep = (bool) preg_match('/^[\w ,.\'’()&\/-]{1,40}$/u', $v);
                if ($keep && $n === 'style') { $v2 = dslCleanCss($v); if ($v2 === '') $keep = false; elseif ($v2 !== $v) { $c->setAttribute($a->nodeName, $v2); continue; } }
                if ($keep && preg_match('/url\(/i', $v) && $n !== 'style') $keep = (bool) preg_match('/^url\(\s*[\'"]?#[A-Za-z][\w-]*[\'"]?\s*\)$/', $v);
                if ($keep && $n === 'filter') $keep = (bool) preg_match('/^url\(\s*[\'"]?#[A-Za-z][\w-]*[\'"]?\s*\)$/', $v) && $t !== 'img';
                if (!$keep) $c->removeAttribute($a->nodeName);
            }
            if ($t === 'img' && !$c->hasAttribute('src')) { $el->removeChild($c); continue; }
            dslWalk($c);
        } elseif ($c instanceof DOMComment || $c instanceof DOMProcessingInstruction || $c instanceof DOMCdataSection) { $el->removeChild($c); }
    }
}
/** the tokens a design uses (photo:N, drive:N, logo:NAME) */
function dslTokens(string $html, string $css): array { preg_match_all('/' . DSL_TOKEN . '/', $html . ' ' . $css, $m); return array_values(array_unique($m[0])); }
/** swap tokens for URLs (or anything) with a callback; a token the callback answers '' for is dropped (an empty picture) */
function dslSwap(string $s, callable $fn): string { return preg_replace_callback('/' . DSL_TOKEN . '/', fn($m) => $fn($m[0]), $s) ?? $s; }
/** the @font-face rules, with a function giving each file's URL */
function dslFontCss(callable $url): string {
    $o = ''; foreach (DSL_FONTS as $fam => $faces) foreach ($faces as [$f, $st, $w]) $o .= '@font-face{font-family:"' . $fam . '";font-style:' . $st . ';font-weight:' . $w . ';font-display:block;src:url(' . $url($f) . ') format("woff2")}';
    return $o;
}
/** the whole page a design is drawn in (the cloud renderer's copy; the editor builds the same in the browser) */
function dslDoc(array $S, string $css, string $html, callable $font, string $csp = ''): string {
    $base = str_replace(['{W}', '{H}'], [(string) $S['W'], (string) $S['H']], DSL_BASE_CSS);
    return '<!doctype html><html><head><meta charset="utf-8">' . ($csp !== '' ? '<meta http-equiv="Content-Security-Policy" content="' . htmlspecialchars($csp, ENT_QUOTES) . '">' : '')
        . '<style>' . dslFontCss($font) . $base . '</style><style>' . $css . '</style></head><body><div class="dsl-canvas">' . $html . '</div></body></html>';
}
/** a render job for the cloud renderer (tools/design-render.mjs): the page with relative file names, and where each file is on the server
    (relative to the account's home). $photos: the design's photos, [{kind: upload|drive, ref, ext}]. $fmt: png | pdf | thumb */
function dslJob(string $id, array $S, string $css, string $html, array $photos, string $fmt): array {
    $site = 'www/traverseplatforms.com'; $pub = $site . '/public_html/peak-desk-28d38d'; $assets = [];
    $font = function (string $f) use (&$assets, $pub) { $n = 'a/f-' . preg_replace('/\.woff2$/', '', $f) . '.woff2'; $assets[$n] = $pub . '/fonts/' . $f; return $n; };
    $tok = function (string $t) use (&$assets, $pub, $site, $photos) {
        if (preg_match('/^logo:([a-z]+(?:-[a-z]+)?)$/', $t, $m)) { if (!isset(DSL_LOGOS[$m[1]])) return ''; $n = 'a/l-' . $m[1] . '.png'; $assets[$n] = $pub . '/' . DSL_LOGOS[$m[1]]; return $n; }
        if (preg_match('/^photo:(\d+)$/', $t, $m) && isset($photos[(int) $m[1]])) {
            $p = $photos[(int) $m[1]]; $k = (int) $m[1];
            if (($p['kind'] ?? '') === 'upload' && preg_match('/^[a-f0-9]{24}$/', (string) $p['ref'])) { $n = 'a/p' . $k . '.jpg'; $assets[$n] = $site . '/peak-desk-data/design/uploads/' . $p['ref'] . '.jpg'; return $n; }
            if (($p['kind'] ?? '') === 'drive' && preg_match('/^[a-f0-9]{16}$/', (string) $p['ref'])) { $e = ($p['ext'] ?? 'jpg') === 'png' ? 'png' : 'jpg'; $n = 'a/p' . $k . '.' . $e; $assets[$n] = $site . '/peak-design-drive/files/' . $p['ref'] . '.' . $e; return $n; }
        }
        return '';
    };
    $doc = dslDoc($S, dslSwap($css, $tok), dslSwap($html, $tok), $font);
    return ['v' => 1, 'job' => $id, 'fmt' => $fmt, 'W' => $S['W'], 'H' => $S['H'], 'bleed' => $S['bleed'], 'scale' => $fmt === 'png' ? $S['scale'] : 1,
        'dpi' => $S['print'] && $fmt === 'png' ? DSL_PRINT_DPI : 0, 'doc' => $doc, 'assets' => $assets];
}

/* ---- 11 Dec: is J.A.R.V.I.S.'s answer a small edit of the open design, or a different design? (Matthew, 11 Dec: his "Valentine's Day"
   design became a Christmas tournament flyer when he asked the chat for something else: "Should we add an option that save new image? and
   then ask if it wants to save the one thats open and then to what folder".) The page asks before replacing a saved design unless this
   says "edit". Simple on purpose:
     the ask names a new or different piece ("a new flyer", "something else", "create something for the tournament", "start over") -> new
     otherwise the words: the share of the open design's words still in the answer (3+ letters, common words left out)
       60% or more kept, same layout (or a small ask: colour, size, a word, bigger...)  -> edit
       under 30% kept                                                                    -> new
       anything between, a layout swap (a quick start redrawn, most class names gone), too few words to tell  -> unsure (the page asks)
   A design that was never saved has nothing to lose: always edit. */
const DSL_NEW_ASK = [
    '/\b(new|different|another|separate|fresh|second|other)\s+(image|design|flyer|post|poster|card|graphic|story|slide|piece|one|banner|ad|invite|invitation|sign)s?\b/i',
    '/\b(create|make|design|build|draw up|whip up|put together|come up with|do|give)\s+(me\s+|us\s+)?(something|a|an|another|one)\b[^.?!]{0,60}\b(for|about)\b/i',
    '/\b(something|anything)\s+(else|different|new)\b/i',
    '/\b(start over|start again|from scratch|start fresh|scrap (this|it|that)|instead of this)\b/i',
];
const DSL_SMALL_ASK = '/\b(colou?rs?|bigger|smaller|larger|size|resize|re-?compose|font|bold|italic|move|shift|align|cent(er|re)|spacing|space|darker|lighter|brighter|typo|spelling|words?|date|time|title|headline|logo|shadow|border|tweak|fix|swap|photo|picture|background|story|portrait|square|landscape|letter|tabloid|postcard|poster size|padding|margin|higher|lower|left|right|up|down)\b/i';
const DSL_STOP = ['the', 'and', 'for', 'with', 'from', 'your', 'you', 'our', 'this', 'that', 'are', 'will', 'all', 'peak', 'pickleball', 'www', 'com', 'peakpickleball', 'join', 'get', 'its', 'not', 'but', 'have', 'has', 'can', 'more', 'out', 'now', 'here'];
/** the words of a design's HTML (what a person reads), lower case, 3+ letters, common words out, each once */
function dslWords(string $s): array {
    $w = preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($s)) ?: [];
    return array_values(array_unique(array_filter($w, fn($t) => mb_strlen($t) >= 3 && !in_array($t, DSL_STOP, true))));
}
function dslText(string $html): string {
    $h = preg_replace('#<(br|/p|/div|/h[1-6]|/li|/span|/text|/tspan)\b[^>]*>#i', ' ', $html) ?? $html;
    return html_entity_decode(strip_tags($h), ENT_QUOTES | ENT_HTML5, 'UTF-8');
}
function dslClasses(string $html): array {
    preg_match_all('/\bclass\s*=\s*"([^"]*)"/i', $html, $m); $c = [];
    foreach ($m[1] as $v) foreach (preg_split('/\s+/', trim($v)) ?: [] as $k) if ($k !== '') $c[$k] = 1;
    return array_keys($c);
}
/** $old: the open design as the page sent it (id, tpl, html or txt); $new: J.A.R.V.I.S.'s design (html) or null.
    Returns kind (none|edit|new|unsure), why, and kept (the share of words kept, or null) */
function dslScope(string $msg, array $old, ?array $new): array {
    if (!$new) return ['kind' => 'none', 'why' => '', 'kept' => null];
    if (!preg_match('/^[a-f0-9]{16}$/', (string) ($old['id'] ?? ''))) return ['kind' => 'edit', 'why' => 'not saved yet', 'kept' => null];
    foreach (DSL_NEW_ASK as $rx) if (preg_match($rx, $msg)) return ['kind' => 'new', 'why' => 'ask', 'kept' => null];
    $free = ($old['tpl'] ?? '') === 'free';
    $ot = $free ? dslText((string) ($old['html'] ?? '')) : implode(' ', array_map('strval', array_values((array) ($old['txt'] ?? []))));
    $ow = dslWords($ot); $nw = dslWords(dslText((string) ($new['html'] ?? '')));
    $kept = count($ow) >= 3 ? round(count(array_intersect($ow, $nw)) / count($ow), 2) : null;
    $small = (bool) preg_match(DSL_SMALL_ASK, $msg);
    $same = false;
    if ($free) {
        $a = dslClasses((string) ($old['html'] ?? '')); $b = dslClasses((string) ($new['html'] ?? ''));
        $u = count(array_unique(array_merge($a, $b))); $same = $u === 0 || count(array_intersect($a, $b)) / $u >= 0.3;
    }
    if ($kept === null) return ['kind' => $small ? 'edit' : 'unsure', 'why' => 'few words', 'kept' => null];
    if ($kept >= 0.6) return ['kind' => ($same || $small) ? 'edit' : 'unsure', 'why' => $same ? 'words kept' : 'layout', 'kept' => $kept];
    if ($kept < 0.3) return ['kind' => 'new', 'why' => 'words', 'kept' => $kept];
    return ['kind' => ($small && $same) ? 'edit' : 'unsure', 'why' => 'some words', 'kept' => $kept];
}
