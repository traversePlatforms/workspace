<?php
declare(strict_types=1);
/* Newsletters on the post calendar (2026-12-12, Matthew: "can we move news letters to the post calendar instead of in the sixfold app. All
 * newletters should be into the post calendars that way we can approve it similiarly to a post since it is going to likely go into the
 * promotions inbox. I may move it into email automation section but from now lets just put it there.")
 *
 * A post of type "newsletter" (targets ["email"]) holds nl = {subject, pre, body, list}: the words in the newsletter's little markup (# headline,
 * ## section, ## ! call-to-action band, - list, [text](https://link), **bold**, ![alt](https://image)). It sits on the calendar on its send
 * date and time like a post, opens to the email as the recipient sees it (rendered by the company's own sender, footer with the unsubscribe
 * link and the postal address included) and the number of people it goes to now.
 *   - Approve: Matthew's own sign-in only (newsletters were always his approval; a client's approver such as Jen may write and change one but
 *     never approve it). The fingerprint (pcFingerprint) covers the subject, preheader, body, list, date and time: any change drops it to draft.
 *   - Sending: never from here. At its time the runner re-checks the fingerprint, marks it "publishing" and hands it to the company's sender
 *     (pcNlCall handoff; for Sixfold 365 the field app's own newsletter code, rounds.php nlpost/nlSweep), which re-reads this post before every
 *     sending run and sends only while it is still going out with the same approval, time and words. The runner reads the sender's progress
 *     each pass and marks the post published (with the counts) when the last email went.
 *   - A company with no sender in instances.php ('newsletter') shows "No newsletter sender connected" and can't approve one. */
if (!defined('PC')) { http_response_code(404); exit; }
const PC_NL_LISTS = ['everyone' => 'Everyone who got in touch: customers and leads with an email, less anyone who unsubscribed'];
const PC_NL_STUCK = 6 * 3600;   /* handed over and still not finished after this long: failed (and emailed), so a stopped job is never silent */
function pcIsNl(array $p): bool { return ($p['type'] ?? '') === 'newsletter'; }
/** the company's newsletter sender, or null: instances.php 'newsletter' => ['api' => path under the site, 'label' => ...] for the client's own company */
function pcNlSender(string $client): ?array {
    $s = PC_INSTANCES[$client]['newsletter'] ?? null; if (!is_array($s) || (string) ($s['api'] ?? '') === '') return null;
    $api = PC_SITE . '/' . ltrim((string) $s['api'], '/');
    return is_file($api) ? ['api' => $api, 'label' => (string) ($s['label'] ?? 'newsletter sender')] : null;
}
/** the PHP that runs the bridge: PHP_BINARY on the command line (the runner) and the test server, /usr/local/bin/php from the web (as the Peak desk) */
function pcPhpBin(): string { return in_array(PHP_SAPI, ['cli', 'cli-server'], true) && PHP_BINARY !== '' ? PHP_BINARY : (is_executable('/usr/local/bin/php') ? '/usr/local/bin/php' : 'php'); }
/** ask the client's sender (nl-bridge.php): info, preview, handoff, status. Always an array with ok; never throws */
function pcNlCall(string $client, string $op, array $in = [], int $timeout = 60): array {
    $s = pcNlSender($client); if (!$s) return ['ok' => false, 'error' => 'No newsletter sender connected.'];
    $cmd = escapeshellarg(pcPhpBin()) . ' ' . escapeshellarg(__DIR__ . '/nl-bridge.php') . ' ' . escapeshellarg($s['api']) . ' ' . escapeshellarg($op);
    $pp = @proc_open($cmd, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    if (!is_resource($pp)) return ['ok' => false, 'error' => 'Could not reach the newsletter sender.'];
    fwrite($pipes[0], json_encode($in, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)); fclose($pipes[0]);
    stream_set_blocking($pipes[1], false); stream_set_blocking($pipes[2], false);
    $out = ''; $t0 = microtime(true);
    while (true) {
        $out .= (string) stream_get_contents($pipes[1]); @stream_get_contents($pipes[2]);
        $stt = proc_get_status($pp); if (!$stt['running']) break;
        if (microtime(true) - $t0 > $timeout) { proc_terminate($pp); break; }
        usleep(50000);
    }
    $out .= (string) stream_get_contents($pipes[1]); fclose($pipes[1]); fclose($pipes[2]); proc_close($pp);
    $j = json_decode(trim($out), true);
    return is_array($j) && array_key_exists('ok', $j) ? $j : ['ok' => false, 'error' => 'The newsletter sender did not answer properly.'];
}
/** a newsletter's words, cleaned the way the page and the loader send them */
function pcNlFields(array $in, array $old = []): array {
    $nl = $old + ['subject' => '', 'pre' => '', 'body' => '', 'list' => 'everyone'];
    if (array_key_exists('subject', $in)) $nl['subject'] = pcClean($in['subject'], 150);
    if (array_key_exists('pre', $in)) $nl['pre'] = pcClean($in['pre'], 200);
    if (array_key_exists('body', $in)) $nl['body'] = pcText($in['body'], 20000);
    if (array_key_exists('list', $in) && isset(PC_NL_LISTS[(string) $in['list']])) $nl['list'] = (string) $in['list'];
    return $nl;
}
/** every reason a newsletter could not go out as shown */
function pcNlProblems(array $S, array $p): array {
    $c = $S['clients'][$p['client']] ?? null; $why = []; $nl = (array) ($p['nl'] ?? []);
    if (!$c || !empty($c['archived'])) $why[] = 'This client is archived.';
    if (!pcNlSender((string) $p['client'])) $why[] = 'No newsletter sender connected for ' . ($c['name'] ?? $p['client']) . ', so a newsletter can\'t be approved or sent here.';
    if (!$p['at']) $why[] = 'Pick a date and time.';
    elseif ((int) $p['at'] < pcNow() + 60) $why[] = 'The time has passed. Pick a time in the future.';
    if (trim((string) ($nl['subject'] ?? '')) === '') $why[] = 'Write the subject line.';
    if (trim((string) ($nl['body'] ?? '')) === '') $why[] = 'Write the newsletter.';
    if (!isset(PC_NL_LISTS[(string) ($nl['list'] ?? '')])) $why[] = 'Pick who it goes to.';
    if ((array) ($p['targets'] ?? []) !== ['email']) $why[] = 'A newsletter goes by email only.';
    if (pcOpenRequest($p)) $why[] = 'A change request is still open.';
    return $why;
}
/** the sender as the page shows it for a client (connected or not; nothing secret) */
function pcNlView(string $client): array { $s = pcNlSender($client); return $s ? ['connected' => true, 'label' => $s['label']] : ['connected' => false]; }
