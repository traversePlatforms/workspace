<?php
/* Nothing in the Peak desk uses this any more. Since 2026-12-10 .5 every email to Peak's own people goes from Peak Partnerships through
 * Microsoft Graph (desk-staffmail.php), and since 2026-12-16 so does the booking heads-up to Matthew (bkNotify now goes to his Peak Outlook,
 * smNotifyMatthew); the "@notify" address here (the Traverse Gmail) is no longer sent to by any Peak code. Before that: the desk's end-of-day email
 * went out through the server's own internal mail path (2026-11-18): the Traverse website's mailbox,
 * public_html/demo/_lib.php send_mail(), the same way the Peak email sender's booking heads-up goes. That file has its own out() and
 * fail(), like desk.php, so it is loaded here in a process of its own. Command line only: desk.php runs it with one JSON message on stdin
 * ({"to","subject","body"}) and reads one JSON answer ({"ok","stage"}). Never opened from the web. */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$m = json_decode((string) stream_get_contents(STDIN), true);
$say = function (array $a) { echo json_encode($a, JSON_UNESCAPED_SLASHES), "\n"; exit($a['ok'] ? 0 : 1); };
/* to "@notify" (2026-11-19, a booking from the desk's booking page): the website's own notify address (Matthew), as the Peak email sender's heads-up */
if (!is_array($m) || (($m['to'] ?? '') !== '@notify' && !filter_var((string) ($m['to'] ?? ''), FILTER_VALIDATE_EMAIL)) || trim((string) ($m['subject'] ?? '')) === '') $say(['ok' => false, 'stage' => 'bad message']);
$lib = dirname(__DIR__, 2) . '/demo/_lib.php';
if (!is_file($lib)) $say(['ok' => false, 'stage' => 'no mail code on this server']);
try {
    require $lib;
    $c = site_config();
    $r = send_mail($c, $m['to'] === '@notify' ? (string) ($c['notify_to'] ?? 'm.sharpe@traverseplatforms.com') : (string) $m['to'], (string) $m['subject'], (string) ($m['body'] ?? ''));
    $say(['ok' => (bool) ($r['ok'] ?? false), 'stage' => (string) ($r['stage'] ?? '') . (isset($r['error']) ? ': ' . mb_substr((string) $r['error'], 0, 160) : '')]);
} catch (Throwable $e) { $say(['ok' => false, 'stage' => mb_substr($e->getMessage(), 0, 160)]); }
