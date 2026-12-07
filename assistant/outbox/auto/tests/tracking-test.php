<?php
declare(strict_types=1);
/* Outbox automations: OPENS AND CLICKS (7 Dec 2026, PK-45). Wrapping (each link that must never be counted stays as it was), the signatures,
   the redirect, the open image, the numbers, the shadow and the preview recording nothing, test sends untracked, nothing about the reader kept.
   php tracking-test.php <assembled auto/lib.php>. Throwaway data folder (OA_DATA), fixed clock (OUTBOX_NOW). Prints "ok <what>" or "FAIL <what>".
   Nothing sends: the only "sender" is the test server's fake adapter, writing to a file in the throwaway folder. */
require $argv[1];
$P = 0; $F = 0;
function t(bool $c, string $w): void { global $P, $F; if ($c) { $P++; echo "ok $w\n"; } else { $F++; echo "FAIL $w\n"; } }
$T0 = obNow(); $at = function (int $s) use ($T0) { putenv('OUTBOX_NOW=' . ($T0 + $s)); };
@mkdir(oaData() . '/ws', 0700, true);
$W = oaWsDefaults(['id' => 'club', 'name' => 'Test club', 'on' => true, 'address' => '1 Test Road, Testville', 'secret' => str_repeat('ab', 24),
    'sending' => ['fromEmail' => 'hello@mail.test.example', 'fromName' => 'Test club', 'domain' => 'mail.test.example', 'on' => true, 'adapter' => 'ses']]);
oaWsSave($W); $W = oaWs('club');
$W2 = oaWsDefaults(['id' => 'other', 'name' => 'Other', 'secret' => str_repeat('cd', 24), 'address' => 'x']); oaWsSave($W2); $W2 = oaWs('other');

$keep = [   /* address => why it must never be counted */
    'mailto:hello@example.com' => 'email address', 'tel:+17195550100' => 'phone number', 'sms:+17195550100' => 'phone number', '#top' => 'not a web address', '[LINK: the class page]' => 'not a web address',
    'https://app.courtreserve.com/Online/Account/Login/7031' => 'sign-in', 'https://example.com/signin?next=/me' => 'sign-in', 'https://example.com/reset-password?token=abc' => 'sign-in', 'https://login.example.com/' => 'sign-in',
    'https://buy.stripe.com/abc123' => 'payment', 'https://square.link/u/xyz' => 'payment', 'https://www.paypal.com/paypalme/club' => 'payment', 'https://peak.example/Online/Payments/Pay?x=1' => 'payment', 'https://club.example/invoice/55' => 'payment', 'https://club.example/checkout' => 'payment',
    'https://club.example/unsubscribe?id=1' => 'unsubscribe', 'https://club.example/email-preferences' => 'unsubscribe',
];
$count = ['https://club.example/classes?a=1&b=2', 'https://club.example/events', 'https://www.google.com/maps?q=club', 'https://club.example/display-case', 'https://club.example/author/jo'];
foreach ($keep as $u => $why) t(oaTrackSkip($u) === $why, 'never counted (' . $why . '): ' . $u . ' -> ' . var_export(oaTrackSkip($u), true));
foreach ($count as $u) t(oaTrackSkip($u) === null, 'counted: ' . $u . ' (' . var_export(oaTrackSkip($u), true) . ')');
t(oaTrackSkip(oaBase() . '/u.php?t=abc.def') === 'unsubscribe' && oaTrackSkip(oaBase() . '/a.php?w=club&f=x.png') !== null, 'Outbox\'s own unsubscribe link and its other addresses are never counted');

/* ---- one Light email with every kind of link */
$blocks = [['t' => 'text', 'h' => true, 'v' => 'Hello'], ['t' => 'text', 'v' => "Hi {first_name},\n\nSee you soon."]];
foreach (array_merge($count, array_keys($keep)) as $i => $u) $blocks[] = ['t' => 'button', 'label' => 'B' . $i, 'link' => $u];
$a = ['id' => 'wel', 'name' => 'Welcome', 'state' => 'Live', 'kind' => 'opted-in', 'purpose' => 'service', 'steps' => [['id' => 's1', 'label' => 'Welcome email', 'versions' => [['v' => 4, 'subject' => 'Hi', 'pre' => '', 'blocks' => $blocks]]]]];
oaAutosSave('club', [$a]);
$person = ['id' => 'm1', 'email' => 'ann@example.com', 'first_name' => 'Ann'];
$m = oaMessage($W, $a, $a['steps'][0], $a['steps'][0]['versions'][0], $person, []);
t($m['meta'] === ['a' => 'wel', 's' => 's1', 'v' => 4, 'p' => 'm1'], 'the built email says which automation, email, version and person (never the address)');
$id = str_repeat('1a', 10);
[$tm, $links, $skipped] = oaTrackWrap($W, $m, $id);
t($links === $count, 'the counted links, numbered in order, each once (' . count($links) . ')');
foreach ($keep as $u => $why) t(str_contains($tm['html'], 'href="' . oaH($u) . '"') && ($why === 'not a web address' || !preg_match('#^https?://#', $u) || str_contains($tm['text'], $u)), 'left exactly as it was in the HTML' . (preg_match('#^https?://#', $u) ? ' and the plain text' : '') . ': ' . $u);
t(str_contains($tm['html'], 'href="' . oaH($m['unsubUrl']) . '"') && str_contains($tm['text'], 'Unsubscribe: ' . $m['unsubUrl']), 'the footer\'s unsubscribe link is never wrapped (HTML and text)');
t($tm['headers'] === $m['headers'] && str_contains($tm['headers']['List-Unsubscribe'], '/u.php?t='), 'the headers (List-Unsubscribe and its one-click) are untouched');
foreach ($count as $n => $u) {
    $tu = oaTrackLinkUrl($W, $id, $n, $u);
    t(str_contains($tm['html'], 'href="' . oaH($tu) . '"') && !str_contains($tm['html'], 'href="' . oaH($u) . '"') && str_contains($tm['text'], ': ' . $tu) && !str_contains($tm['text'], ': ' . $u . "\n"), 'wrapped in HTML and text: ' . $u);
}
t(preg_match('#^https://traverseplatforms\.com/outbox-092b0f/auto/r\.php\?w=club&c=' . $id . '\.0&s=[A-Za-z0-9_-]{22}$#', oaTrackLinkUrl($W, $id, 0, $count[0])) === 1, 'a counted link: r.php on traverseplatforms.com, the workspace, the email id and link number, a signature (no address, no name)');
$px = oaTrackPixel($W, $id);
t(substr_count($tm['html'], '/o.php?') === 1 && str_contains($tm['html'], $px . '</body>'), 'one open image, just before </body>');
t(preg_match('#src="https://traverseplatforms\.com/outbox-092b0f/auto/o\.php\?w=club&amp;o=' . $id . '&amp;s=[A-Za-z0-9_-]{22}" width="1" height="1" alt=""#', $px) === 1, 'the open image: 1x1, empty alt, signed');
/* the only differences: the pixel and the wrapped links */
$back = str_replace($px, '', $tm['html']); $bt = $tm['text'];
foreach ($links as $n => $u) { $back = str_replace(oaH(oaTrackLinkUrl($W, $id, $n, $u)), oaH($u), $back); $bt = str_replace(oaTrackLinkUrl($W, $id, $n, $u), $u, $bt); }
t($back === $m['html'] && $bt === $m['text'], 'take the image out and put the addresses back: byte for byte the email as built');

/* ---- Full design, with custom HTML */
$fv = ['v' => 2, 'subject' => 'Full', 'pre' => '', 'design' => 'full', 'logo' => true, 'text' => '', 'blocks' => [
    ['t' => 'hero', 'src' => 'https://club.example/h.png', 'alt' => 'Hero', 'link' => 'https://club.example/hero'],
    ['t' => 'html', 'html' => '<p>Custom for {first_name}: <a href="https://club.example/custom?x=1&amp;y=2">Custom link</a> <a href="mailto:hi@club.example">Mail</a> <a href="https://buy.stripe.com/zz">Pay</a></p>'],
    ['t' => 'bigbutton', 'label' => 'Go', 'link' => 'https://club.example/go']]];
$mf = oaMessage($W, $a, $a['steps'][0], $fv, $person, []);
[$tf, $lf] = oaTrackWrap($W, $mf, $id);
t(in_array('https://club.example/custom?x=1&y=2', $lf, true) && in_array('https://club.example/go', $lf, true), 'full design: links in custom HTML and the big button are counted (' . implode(', ', $lf) . ')');
t(in_array('https://club.example/hero', $lf, true) || !str_contains($mf['html'], 'club.example/hero'), 'full design: a linked hero image is counted too');
t(str_contains($tf['html'], 'href="mailto:hi@club.example"') && str_contains($tf['html'], 'href="https://buy.stripe.com/zz"') && str_contains($tf['html'], 'href="' . oaH($mf['unsubUrl']) . '"'), 'full design: mailto, pay and unsubscribe links stay as they were, custom HTML included');
t(substr_count($tf['html'], '/o.php?') === 1, 'full design: one open image');
$back = str_replace(oaTrackPixel($W, $id), '', $tf['html']); foreach ($lf as $n => $u) $back = str_replace(oaH(oaTrackLinkUrl($W, $id, $n, $u)), oaH($u), $back);
t($back === $mf['html'], 'full design: only the image and the links differ');

/* ---- the preview: says what would be counted, records nothing */
$plan = oaTrackPlan($W, $m);
t($plan['pixel'] === true && $plan['links'] === $count && count($plan['skipped']) === count($keep) + 1, 'the preview\'s plan: the open image, ' . count($plan['links']) . ' links counted, ' . count($plan['skipped']) . ' never (with the unsubscribe link)');
t(!is_dir(oaTrackDir('club')), 'building, wrapping and the preview plan write nothing');

/* ---- a send through the fake adapter is noted and wrapped; a test send is not */
putenv('OA_FAKE_SENDER=' . oaData() . '/fake-sent.log');
$d = oaDeliver($W, $a, $person, $m);
t($d['ok'] && preg_match('/^[0-9a-f]{20}$/', $d['trackId']) === 1, 'a send (fake adapter) gets its own random id');
$rows = oaTrackRows('club', 'sends.jsonl');
t(count($rows) === 1 && $rows[0]['t'] === 'send' && $rows[0]['a'] === 'wel' && $rows[0]['s'] === 's1' && $rows[0]['v'] === 4 && $rows[0]['p'] === 'm1' && $rows[0]['links'] === $count, 'the send is noted with automation, email, version, person id and the links it carried');
$raw = (string) file_get_contents(oaTrackDir('club') . '/sends.jsonl');
t(!str_contains($raw, '@') && !str_contains($raw, 'Ann'), 'the note holds no address and no name');
t((fileperms(oaTrackDir('club') . '/sends.jsonl') & 0777) === 0600 && (fileperms(oaTrackDir('club')) & 0777) === 0700, 'the tracking files are private (0600, folder 0700)');
$sid = $d['trackId'];
$d2 = oaDeliver($W, $a, $person, $m, ['test' => true]);
t($d2['ok'] && $d2['trackId'] === '' && count(oaTrackRows('club', 'sends.jsonl')) === 1, 'a test send goes untracked and is noted nowhere');
$Wn = $W; $Wn['secret'] = '';
$x = oaTrackSend($Wn, $m, $m['meta']); t($x['html'] === $m['html'] && $x['trackId'] === '', 'no workspace secret: the email goes as built (untracked), never with broken links');
$Wo = $W; $Wo['sending']['on'] = false; $d3 = oaDeliver($Wo, $a, $person, $m);
t(!$d3['ok'] && count(oaTrackRows('club', 'sends.jsonl')) === 1, 'a refused send (a gate) is never noted');
putenv('OA_FAKE_SENDER=');
$d4 = oaDeliver($W, $a, $person, $m); $rr = oaTrackRows('club', 'sends.jsonl');
t(!$d4['ok'] && count($rr) === 1, 'this build without the fake adapter: refused at the first gate, nothing noted');

/* ---- clicks: the signature, the redirect, scanners */
$ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
$sig = fn(int $n) => oaTrackSig($W, 'c|' . $sid . '|' . $n . '|' . hash('sha256', $count[$n]));
$at(5);
t(oaTrackClick('club', $sid . '.0', $sig(0), $ua) === $count[0], 'a click in the first minute still forwards to the right address');
$ev = oaTrackRows('club', 'events.jsonl'); t(end($ev)['t'] === 'scan', 'but counts as a scan (mail scanners open links as the email lands)');
$at(600);
t(oaTrackClick('club', $sid . '.0', $sig(0), $ua) === $count[0] && oaTrackClick('club', $sid . '.1', $sig(1), $ua) === $count[1] && oaTrackClick('club', $sid . '.1', $sig(1), $ua) === $count[1], 'a click forwards to exactly the address the email carried');
t(oaTrackClick('club', $sid . '.2', $sig(2), 'Mozilla/5.0 (compatible; Proofpoint URL Defense)') === $count[2] && oaTrackClick('club', $sid . '.2', $sig(2), '') === $count[2] && oaTrackClick('club', $sid . '.2', $sig(2), $ua, true) === $count[2], 'a known scanner, no browser name, or a HEAD request: forwarded, counted as a scan');
$nEv = count(oaTrackRows('club', 'events.jsonl'));
t(oaTrackClick('club', $sid . '.1', $sig(0), $ua) === null, 'link 0\'s signature on link 1: refused (no redirect)');
t(oaTrackClick('club', $sid . '.0', substr($sig(0), 0, -1) . (substr($sig(0), -1) === 'A' ? 'B' : 'A'), $ua) === null, 'one character of the signature changed: refused');
t(oaTrackClick('club', $sid . '.0', '', $ua) === null, 'no signature: refused');
t(oaTrackClick('other', $sid . '.0', $sig(0), $ua) === null, 'the same link under another workspace: refused');
$fake = str_repeat('9f', 10); t(oaTrackClick('club', $fake . '.0', oaTrackSig($W, 'c|' . $fake . '|0|' . hash('sha256', 'https://evil.example/')), $ua) === null, 'a made-up email id, even correctly signed for an address of its own: refused (the address only ever comes from the send\'s own note)');
t(oaTrackClick('club', $sid . '.9', oaTrackSig($W, 'c|' . $sid . '|9|' . hash('sha256', 'https://evil.example/')), $ua) === null, 'a link number the email never had: refused');
t(oaTrackClick('club', $sid . '.0', oaTrackSig($W2, 'c|' . $sid . '|0|' . hash('sha256', $count[0])), $ua) === null, 'signed with another workspace\'s secret: refused');
foreach (['../x', 'CLUB', ''] as $bad) t(oaTrackClick($bad, $sid . '.0', $sig(0), $ua) === null, 'a bad workspace name (' . json_encode($bad) . '): refused');
foreach ([$sid, $sid . '.', $sid . '.0.0', $sid . '.-1', 'zz' . substr($sid, 2) . '.0', $sid . '.0 '] as $bad) t(oaTrackClick('club', $bad, $sig(0), $ua) === null, 'a broken link id (' . json_encode($bad) . '): refused');
/* the note edited on the server to point elsewhere: the signature covers the address, so it no longer matches */
$f = oaTrackDir('club') . '/sends.jsonl'; $keepRaw = (string) file_get_contents($f);
file_put_contents($f, str_replace(json_encode($count[0], JSON_UNESCAPED_SLASHES), '"https://evil.example/"', $keepRaw));
t(oaTrackClick('club', $sid . '.0', $sig(0), $ua) === null, 'the stored address changed after sending: refused (the signature covers the address)');
file_put_contents($f, $keepRaw);
t(count(oaTrackRows('club', 'events.jsonl')) === $nEv, 'no refused link is logged');

/* ---- opens */
$osig = oaTrackSig($W, 'o|' . $sid);
t(oaTrackOpen('club', $sid, $osig, 'Mozilla/5.0 (Windows NT 5.1; rv:11.0) Gecko Firefox/11.0 (via ggpht.com GoogleImageProxy)'), 'an open (through Gmail\'s image proxy) is counted');
t(oaTrackOpen('club', $sid, $osig, $ua) && oaTrackOpen('club', $sid, $osig, ''), 'and every later load');
t(!oaTrackOpen('club', $sid, substr($osig, 1) . 'x', $ua) && !oaTrackOpen('other', $sid, $osig, $ua) && !oaTrackOpen('club', $fake, oaTrackSig($W, 'o|' . $fake), $ua) && !oaTrackOpen('club', $sid, oaTrackSig($W, 'c|' . $sid), $ua), 'a bad signature, another workspace, an unknown email or a link\'s signature: not counted');
$ev = oaTrackRows('club', 'events.jsonl'); $opens = array_values(array_filter($ev, fn($e) => $e['t'] === 'open'));
t(count($opens) === 3 && $opens[0]['via'] === 'gmail' && !isset($opens[1]['via']), 'three opens; the Gmail one marked');
$er = (string) file_get_contents(oaTrackDir('club') . '/events.jsonl');
t(!preg_match('/@|Mozilla|iPhone|127\.0\.0\.1|ip/i', $er), 'the event log holds no address, no browser string and no IP');

/* ---- the numbers: three more people, a second version, a refused send */
putenv('OA_FAKE_SENDER=' . oaData() . '/fake-sent.log'); $at(0);
$ids = [];
foreach (['m2', 'm3'] as $pid) $ids[$pid] = oaDeliver($W, $a, ['id' => $pid, 'email' => $pid . '@example.com', 'first_name' => ''], oaMessage($W, $a, $a['steps'][0], $a['steps'][0]['versions'][0], ['id' => $pid, 'email' => $pid . '@example.com'], []))['trackId'];
$v5 = ['v' => 5, 'subject' => 'Hi again', 'pre' => '', 'blocks' => [['t' => 'button', 'label' => 'Events', 'link' => 'https://club.example/events']]];
$ids['m4'] = oaDeliver($W, $a, ['id' => 'm4', 'email' => 'm4@example.com'], oaMessage($W, $a, $a['steps'][0], $v5, ['id' => 'm4', 'email' => 'm4@example.com'], []))['trackId'];
oaTrackFail('club', $ids['m3']);   /* the sender refused it after the note */
putenv('OA_FAKE_SENDER=');
$at(3600);
oaTrackOpen('club', $ids['m2'], oaTrackSig($W, 'o|' . $ids['m2']), $ua);
oaTrackClick('club', $ids['m2'] . '.1', oaTrackSig($W, 'c|' . $ids['m2'] . '|1|' . hash('sha256', $count[1])), $ua);
oaTrackOpen('club', $ids['m3'], oaTrackSig($W, 'o|' . $ids['m3']), $ua);   /* a failed send's events never count */
oaTrackClick('club', $ids['m4'] . '.0', oaTrackSig($W, 'c|' . $ids['m4'] . '|0|' . hash('sha256', 'https://club.example/events')), $ua);
$S = oaTrackStats('club', 30); $x = $S['auto']['wel'] ?? null;
t($S['total']['sent'] === 3 && $S['failed'] === 1, 'sent: 3 (the refused one is left out)');
t($S['total']['opened'] === 2 && $S['total']['opens'] === 4, 'opened: 2 emails, 4 opens (Ann 3, m2 1)');
t($S['total']['clicked'] === 3 && $S['total']['clicks'] === 5 && $S['total']['scans'] === 4, 'clicked: 3 emails, 5 clicks; 4 scans counted apart, never as clicks');
t($S['total']['via'] === ['gmail' => 1], 'opens through Gmail\'s proxy: 1 email');
$e4 = array_values(array_filter($x['emails'], fn($e) => $e['v'] === 4))[0]; $e5 = array_values(array_filter($x['emails'], fn($e) => $e['v'] === 5))[0];
t($x['sent'] === 3 && count($x['emails']) === 2 && $e4['sent'] === 2 && $e5['sent'] === 1, 'by email and version: v4 sent 2, v5 sent 1');
$lk = []; foreach ($e4['links'] as $l) $lk[$l['url']] = [$l['clicks'], $l['people']];
t($lk[$count[0]] === [1, 1] && $lk[$count[1]] === [3, 2] && $lk[$count[2]] === [0, 0] && count($lk) === count($count), 'by link: classes 1 click (1 person), events 3 clicks (2 people), maps 0 (scans not counted)');
t($e5['links'] === [['url' => 'https://club.example/events', 'clicks' => 1, 'people' => 1]] && $e5['clicked'] === 1, 'v5: its own link and click');
$at(40 * 86400);
t(oaTrackStats('club', 30)['total']['sent'] === 0 && oaTrackStats('club', 0)['total']['sent'] === 3, 'the period: nothing in the last 30 days 40 days on; all time still 3');
$at(0);

/* ---- Shadow records nothing */
oaSeed('demo'); $D = oaWs('demo'); $D['on'] = true; oaWsSave($D);
$r = oaTick('demo');
t(($r['demo'] ?? 0) > 0 && !is_dir(oaTrackDir('demo')), 'the shadow run (' . ($r['demo'] ?? 0) . ' would-sends today) records no send, open or click');
echo "$P passed, $F failed\n"; exit($F ? 1 : 0);
