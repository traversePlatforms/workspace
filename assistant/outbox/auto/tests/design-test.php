<?php
declare(strict_types=1);
/* Outbox automations: FULL DESIGN emails (7 Dec 2026). The blocks, the custom-HTML sanitizer (each banned thing taken out), merge fields
   and links inside full design, the footer that is always there, the plain-text copy, the approval checks and loading a finished draft.
   php design-test.php <assembled auto/lib.php> [draft.html draft.txt]. Throwaway data folder (OA_DATA). Prints "ok <what>" or "FAIL <what>". Nothing sends. */
require $argv[1];
$P = 0; $F = 0;
function t(bool $c, string $w): void { global $P, $F; if ($c) { $P++; echo "ok $w\n"; } else { $F++; echo "FAIL $w\n"; } }
@mkdir(oaData() . '/ws', 0700, true);
oaSeed('peak'); $W = oaWs('peak'); $W['secret'] = str_repeat('ef', 24); oaWsSave($W); $W = oaWs('peak');
$A = oaAutos('peak'); $bi = oaAutoFind($A, 'birthday'); $a = $A[$bi]; $st = $a['steps'][0];
$C = $W['brand']['colors'];
$person = ['id' => 'p9', 'email' => 'jo@example.com', 'first_name' => 'Jo'];
$msg = fn(array $v, array $p = null) => oaMessage($W, $a, $st, $v + ['v' => 9, 'subject' => 'Hi {first_name}', 'pre' => 'Pre {first_name}'], $p ?? $person, []);

/* ---- the sanitizer: each banned thing is taken out */
$san = fn(string $h) => oaSanitizeHtml($h)['html'];
$cases = [
    ['<p>ok</p><script>alert(1)</script>', 'script'],
    ['<p>ok</p><SCRIPT type="text/javascript">alert(1)</SCRIPT>', 'script in capitals'],
    ['<p>ok</p><iframe src="https://evil.example"></iframe>', 'iframe'],
    ['<p>ok</p><form action="https://evil.example"><input name="pw"><button>Go</button></form>', 'form, input and button'],
    ['<p>ok</p><object data="x.swf"></object><embed src="x.swf">', 'object and embed'],
    ['<p>ok</p><style>p{color:red}</style>', 'style block'],
    ['<p>ok</p><link rel="stylesheet" href="https://evil.example/x.css"><meta http-equiv="refresh" content="0;url=https://evil.example"><base href="https://evil.example/">', 'link, meta and base'],
    ['<p>ok</p><svg onload="alert(1)"><circle r="1"/></svg>', 'svg'],
];
foreach ($cases as [$h, $what]) { $o = $san($h); t(str_contains($o, '<p>ok</p>') && !preg_match('#<(script|iframe|form|input|button|object|embed|style|link|meta|base|svg)\b#i', $o) && !str_contains($o, 'alert') && !str_contains($o, 'evil') && !str_contains($o, 'color:red'), 'sanitizer takes out ' . $what . ': ' . $o); }
$o = $san('<p onclick="alert(1)" onmouseover="x()" ONLOAD="y()" style="color:#123456">Hi</p><img src="https://x.example/a.png" onerror="alert(2)" alt="A">');
t(!preg_match('/\son[a-z]+=/i', $o) && str_contains($o, 'style="color:#123456"') && str_contains($o, 'alt="A"'), 'sanitizer takes out every on* attribute and keeps inline styles: ' . $o);
foreach (['javascript:alert(1)', 'JaVaScRiPt:alert(1)', " java\tscript:alert(1)", 'vbscript:msgbox(1)', 'data:text/html;base64,PHNjcmlwdD4=', '&#106;avascript:alert(1)'] as $u) {
    $o = $san('<a href="' . $u . '">x</a><img src="' . $u . '" alt="i">');
    t(!preg_match('/href=|src=|<img/i', $o) && str_contains($o, '<a>x</a>'), 'sanitizer drops the URL ' . json_encode($u) . ': ' . $o);
}
$o = $san('<div style="background:url(https://x.example/t.png);color:red;width:expression(alert(1));behavior:url(x.htc);-moz-binding:url(x)">a</div>');
t(str_contains($o, 'color:red') && !preg_match('/url|expression|behavior|binding/i', $o), 'sanitizer drops CSS that could run or fetch (url(), expression(), behavior, -moz-binding): ' . $o);
$o = $san('<p>a<!-- a comment -->b</p><marquee>m</marquee><custom-tag>kept text</custom-tag>');
t($o === '<p>ab</p>kept text', 'comments and marquee go; an unknown tag keeps only its text: ' . $o);
$o = $san('<a href="https://ok.example/?a=1&amp;b=2" target="_top">ok</a> <a href="mailto:hi@example.com">m</a> <a href="tel:+17195550100">t</a> <a href="[FILL: link]">f</a>');
t(str_contains($o, 'href="https://ok.example/?a=1&amp;b=2"') && !str_contains($o, 'target') && str_contains($o, 'href="mailto:hi@example.com"') && str_contains($o, 'href="tel:+17195550100"') && str_contains($o, 'href="[FILL: link]"'), 'safe links stay (https, mailto, tel, [placeholder]); a target other than _blank goes: ' . $o);
$o = $san('<html><head><title>T</title><style>.x{}</style></head><body><p>Body only</p></body></html>');
t($o === '<p>Body only</p>', 'a whole pasted document: only its body is kept: ' . $o);
$big = '<p>' . str_repeat('x', OA_HTML_MAX + 10) . '</p>';
t(is_string(oaCleanBlock(['t' => 'html', 'html' => $big], true)) && str_contains((string) oaCleanBlock(['t' => 'html', 'html' => $big], true), 'KB'), 'custom HTML over 100 KB is refused on save');
t(oaCleanBlock(['t' => 'hero', 'src' => 'a.png', 'alt' => 'x'], false) === null, 'a light email keeps no full-design block');
t(oaCleanBlock(['t' => 'html', 'html' => '<p onclick="x()">Hi</p><script>bad()</script>'], true) === ['t' => 'html', 'html' => '<p>Hi</p>'], 'custom HTML is sanitized when saved');
t(is_string(oaCleanBlock(['t' => 'bigbutton', 'label' => 'Go', 'link' => 'javascript:alert(1)'], true)), 'a big button with a javascript: link is refused');

/* ---- every new block renders, with the brand colours */
$blocks = [
    ['t' => 'hero', 'src' => 'peak-logo-fit-black.png', 'alt' => 'Courts at {first_name}\'s club', 'link' => 'https://example.com/hero'],
    ['t' => 'band', 'c' => 'heading', 'kicker' => 'Happy birthday', 'h' => 'For you, {first_name}', 'v' => 'A line.', 'align' => 'center'],
    ['t' => 'offer', 'c' => 'button', 'big' => '50% off', 'h' => 'Peak gear', 'small' => 'One month'],
    ['t' => 'cols', 'items' => [['src' => 'a.png', 'alt' => 'Left', 'h' => 'Left head', 'v' => 'Left text', 'label' => 'Book', 'link' => 'https://example.com/book'], ['src' => 'https://img.example/b.png', 'alt' => 'Right', 'h' => 'Right head', 'v' => 'Right text', 'label' => 'Visit', 'link' => 'https://example.com/visit']]],
    ['t' => 'plans', 'items' => [['name' => 'Play', 'price' => '$59', 'per' => 'a month', 'v' => "Courts\nClinics", 'label' => 'Join', 'link' => 'https://example.com/join'], ['name' => 'Unlimited', 'price' => '$99', 'per' => 'a month', 'v' => 'Everything', 'label' => 'Join', 'link' => 'https://example.com/join2']]],
    ['t' => 'bigbutton', 'c' => 'button', 'label' => 'Claim it, {first_name}', 'link' => 'https://example.com/claim?who={first_name}'],
    ['t' => 'html', 'html' => '<table role="presentation" width="100%"><tr><td class="col" style="padding:10px"><p>Custom for {first_name}</p><a href="https://example.com/custom">Custom link</a></td></tr></table><script>x()</script>'],
    ['t' => 'text', 'v' => 'Plain words, {first_name}.'], ['t' => 'button', 'label' => 'Small', 'link' => 'https://example.com/small'],
];
$m = $msg(['blocks' => $blocks, 'design' => 'full', 'logo' => true, 'text' => '']);
$h = $m['html'];
t(str_contains($h, 'width="600" style="display:block;width:100%;max-width:600px') && str_contains($h, 'alt="Courts at Jo&#039;s club"') && str_contains($h, 'href="https://example.com/hero"'), 'hero: full width, alt text, its link');
t(str_contains($h, 'background:' . $C['heading'] . ';padding:30px 32px') && str_contains($h, 'For you, Jo') && str_contains($h, 'color:#ffffff'), 'colour band: the brand colour, white text on navy, merge field filled');
t(str_contains($h, 'background:' . $C['button'] . ';border-radius:12px;padding:26px 20px') && str_contains($h, '50% off') && str_contains($h, 'color:' . $C['heading']), 'offer tile: big number on the button colour, navy text (better contrast than white on cyan)');
t(substr_count($h, 'class="col" width="50%" valign="top" style="width:50%;padding:0 8px 22px') === 2 && str_contains($h, '@media only screen and (max-width:620px){.col{display:block!important;width:100%!important'), 'two columns: two cells that stack on phones');
t(substr_count($h, 'class="col" width="50%" valign="top" style="width:50%;padding:0 6px') === 2 && str_contains($h, '$59') && str_contains($h, '<p style="margin:8px 0 0;font:14px/1.4 Inter, Arial, Helvetica, sans-serif;color:' . $C['text'] . '">Clinics</p>'), 'plan cards: one card per plan, a line per feature');
t(str_contains($h, 'padding:17px 34px;font:800 18px/1') && str_contains($h, 'Claim it, Jo') && str_contains($h, 'href="https://example.com/claim?who={first_name}"'), 'big button: large, merge field in the label (a link is kept as written, as in light)');
t(str_contains($h, '<p>Custom for Jo</p>') && !str_contains($h, '<script') && !str_contains($h, 'x()'), 'custom HTML: merge field filled, the script taken out again when built');
t(str_contains($h, 'Plain words, Jo.') && str_contains($h, 'href="https://example.com/small"'), 'the light blocks work in full design too');
t(str_contains($h, 'peak-logo-fit-black.png') && strpos($h, 'peak-logo-fit-black.png') < strpos($h, 'For you'), 'the brand logo row is at the top');
$m0 = $msg(['blocks' => $blocks, 'design' => 'full', 'logo' => false, 'text' => '']);
t(substr_count($m0['html'], 'peak-logo-fit-black.png') === 1, 'logo row off: only the hero uses the logo file');

/* ---- merge fields: escaped in HTML, fallback when empty */
$mx = $msg(['blocks' => [['t' => 'html', 'html' => '<p>Hi {first_name}</p>'], ['t' => 'band', 'h' => 'Hey {first_name}', 'v' => '', 'c' => 'heading']], 'design' => 'full'], ['id' => 'x', 'email' => 'x@example.com', 'first_name' => '<b>Al & "Co"</b>']);
t(str_contains($mx['html'], '<p>Hi &lt;b&gt;Al &amp; &quot;Co&quot;&lt;/b&gt;</p>') && !str_contains($mx['html'], '<b>Al'), 'a merge value inside custom HTML is escaped (a name cannot add markup)');
$mf = $msg(['blocks' => [['t' => 'html', 'html' => '<p>Hi {first_name}</p>']], 'design' => 'full'], ['id' => 'y', 'email' => 'y@example.com', 'first_name' => '']);
t(str_contains($mf['html'], '<p>Hi ' . oaH((string) $W['fallbacks']['first_name']) . '</p>') && $mf['subject'] === 'Hi ' . $W['fallbacks']['first_name'], 'an empty first name takes the workspace fallback, in HTML and subject');

/* ---- links: the same rules as light. The unsubscribe link is never rewritten or wrapped, and is the signed one */
preg_match_all('/href="([^"]+)"/', $h, $hm);
t(in_array($m['unsubUrl'], array_map(fn($x) => html_entity_decode($x), $hm[1]), true) && str_contains($m['unsubUrl'], '/u.php?t=') && oaUnsubRead(explode('t=', $m['unsubUrl'])[1]) !== null, 'the footer\'s unsubscribe link is the signed one, unwrapped');
t(count(array_filter($hm[1], fn($x) => str_contains($x, 'example.com'))) === 10, 'every content link goes out as written (10: hero, two column images and links, two plans, big button, custom, small button), nothing dropped');
$ml = oaMessage($W, $a, $st, ['v' => 1, 'subject' => 's', 'pre' => '', 'blocks' => [['t' => 'button', 'label' => 'B', 'link' => 'https://example.com/b']]], $person, []);
t($ml['headers']['List-Unsubscribe'] === $m['headers']['List-Unsubscribe'] && $m['headers']['List-Unsubscribe-Post'] === 'List-Unsubscribe=One-Click', 'full design carries the same one-click List-Unsubscribe headers as light');
t(!str_contains($h, '/r.php') && !str_contains($h, '?o=') && !str_contains($ml['html'], '/r.php'), 'no click wrapping or open pixel in either design (automations have none yet; nothing sends)');

/* ---- the footer is always there and cannot be removed */
$foot = fn(array $mm) => str_contains($mm['html'], '1730 Briargate') && str_contains($mm['html'], '>Unsubscribe</a>') && str_contains($mm['text'], 'Unsubscribe: ' . $mm['unsubUrl']) && str_contains($mm['text'], '1730 Briargate');
t($foot($m), 'full design: the footer (address, unsubscribe) in HTML and plain text');
$me = $msg(['blocks' => [], 'design' => 'full', 'logo' => false]);
t($foot($me), 'an empty full design still has the footer');
$mh = $msg(['blocks' => [['t' => 'html', 'html' => '</td></tr></table></td></tr></table><div style="display:none">hidden</div><!--']], 'design' => 'full']);
t($foot($mh) && substr_count($mh['html'], '</table>') >= 2, 'custom HTML that tries to close the layout early: the footer is still there');
$mt = $msg(['blocks' => [['t' => 'text', 'v' => 'x']], 'design' => 'full', 'text' => 'My own words, {first_name}.']);
t(str_starts_with($mt['text'], 'My own words, Jo.') && $foot($mt), 'an edited plain text is used (merge fields filled), and the footer is still added');

/* ---- the plain-text version is made from the blocks */
$tx = $m['text'];
t(str_contains($tx, 'HAPPY BIRTHDAY') && str_contains($tx, 'FOR YOU, JO') && str_contains($tx, "50% off\nPeak gear\nOne month") && str_contains($tx, "Book: https://example.com/book") && str_contains($tx, 'Play: $59 a month') && str_contains($tx, '- Clinics')
    && str_contains($tx, 'Claim it, Jo: https://example.com/claim?who={first_name}') && str_contains($tx, 'Custom for Jo') && str_contains($tx, 'Custom link: https://example.com/custom') && !str_contains($tx, '<'), 'plain text from every block (band, offer, columns, plans, big button, custom HTML with its link)');

/* ---- approval checks */
$fa = $a; $fa['steps'][0]['versions'][] = ['v' => 2, 'subject' => 'Hi', 'pre' => '', 'design' => 'full', 'logo' => true, 'text' => '', 'blocks' => [['t' => 'hero', 'src' => 'x.png', 'alt' => '', 'link' => ''], ['t' => 'offer', 'big' => '[AMOUNT]', 'h' => '', 'small' => '', 'c' => 'button'], ['t' => 'html', 'html' => '<p>{nickname} [FILL: x]</p>']]];
$bl = implode(' | ', oaBlockers($W, $fa));
t(str_contains($bl, 'the hero image has no alt text') && str_contains($bl, '2 blanks to fill in') && str_contains($bl, 'unknown merge field {nickname}'), 'approval is blocked by a hero without alt text, [brackets] inside new blocks and custom HTML, and unknown merge fields: ' . $bl);

/* ---- loading a finished draft (the birthday) as a new version; the state does not change */
$draft = $argv[2] ?? ''; $dtxt = $argv[3] ?? '';
if ($draft !== '' && is_file($draft)) {
    $before = $a['state']; $nv = count($st['versions']);
    $r = oaLoadDesign('peak', 'birthday', 0, (string) file_get_contents($draft), (string) file_get_contents($dtxt), 'test', 'draft 05');
    $A2 = oaAutos('peak'); $a2 = $A2[oaAutoFind($A2, 'birthday')]; $v2 = oaStepCur($a2['steps'][0]);
    t(!isset($r['error']) && count($a2['steps'][0]['versions']) === $nv + 1 && $v2['design'] === 'full' && $v2['logo'] === false && $a2['state'] === $before, 'the birthday draft loads as a new full-design version; the state stays ' . $before);
    t(str_starts_with($v2['subject'], 'Happy birthday from Peak') && str_starts_with($v2['pre'], '50% off any full-price') && !str_contains($v2['text'], '{unsubscribe_url}') && !str_contains($v2['blocks'][0]['html'], '{unsubscribe_url}'), 'subject and preview text from the draft; the draft\'s own footer left out');
    $mb = oaMessage($W, $a2, $a2['steps'][0], $v2, $person, []);
    t($foot($mb) && str_contains($mb['html'], 'Hi Jo, thanks for being part of Peak') && substr_count($mb['html'], '1730 Briargate Blvd, Colorado Springs') === 1, 'the birthday email: merge field filled, Outbox\'s footer exactly once');
    t(in_array('Birthday email: 6 blanks to fill in.', oaBlockers($W, $a2), true) && !array_filter(oaBlockers($W, $a2, false), fn($x) => str_contains($x, 'blank')), 'the birthday still cannot be approved: its [IMAGE] and [FILL] blanks (each once; 14 Dec: they do not stop Send for approval): ' . implode(' | ', oaBlockers($W, $a2)));
    $A3 = $A2; $A3[oaAutoFind($A3, 'birthday')]['state'] = 'Live'; oaAutosSave('peak', $A3);
    t(isset(oaLoadDesign('peak', 'birthday', 0, '<p>x</p>', '', 'test', 'x')['error']), 'loading over a Live automation is refused');
    oaAutosSave('peak', $A2);
}
echo "$P passed, $F failed\n"; exit($F ? 1 : 0);
