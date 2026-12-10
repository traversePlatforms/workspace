<?php
/* Review replies (9 Dec 2026, Matthew: a system for replying to Peak's Google reviews; HE approves every reply, nothing posts by itself, not
 * even a 5-star thank-you). The page is reviews/ in the Peak app; the work is done by the server tool assistant-private/gbp-reviews.php
 * (it holds the review words and the Google sign-in; it reads every review nightly, J.A.R.V.I.S. drafts a reply for each one waiting and
 * tells Matthew). This file is the page's door to it:
 *   rvlist                   the waiting reviews (1-3 stars first), their drafts, the skipped ones and the post log
 *   rvsave {id, text}        his edit of a draft          rvskip / rvunskip {id}
 *   rvredraft {id, note}     a fresh draft (note: what to change, optional)
 *   rvpost {id, text}        Approve & post: the ONLY way a reply reaches Google
 * Who: Matthew's own login (rvOwner: Matthew Sharpe). The read-only Claude Check account may look (rvlist) and nothing else. Everyone else: 403, no tile.
 * Never through J.A.R.V.I.S. (php desk.php as: refused in handleIn) and never while Matthew sees someone else's desk (X-View-As makes him
 * that person, who may not). Approve & post writes a ticket (tickets/<random>.json in the reviews data: who, which review, the SHA-256 of the
 * exact words, when) and hands it to gbp-reviews.php post, which refuses without one, uses it once and only within 2 minutes. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const RV_ACTIONS = ['rvlist', 'rvsave', 'rvskip', 'rvunskip', 'rvredraft', 'rvpost'];
const RV_LOOKER = 'Claude Check';
function rvLooker(string $me): bool { return strcasecmp(trim($me), RV_LOOKER) === 0; }
/** Matthew's own login (the test server's stand-in: DESK_RV_OWNER, so the desk's other tests keep their tile lists) */
function rvOwner(string $me): bool { if (strcasecmp(trim($me), 'Matthew Sharpe') === 0) return true; $t = rvTest() ? trim((string) getenv('DESK_RV_OWNER')) : ''; return $t !== '' && strcasecmp(trim($me), $t) === 0; }
function rvMay(string $me): bool { return rvOwner($me) || rvLooker($me); }
function rvTest(): bool { return in_array(PHP_SAPI, ['cli', 'cli-server'], true); }
function rvTool(): string { return (rvTest() ? (string) getenv('DESK_RV_TOOL') : '') ?: dirname(__DIR__, 3) . '/assistant-private/gbp-reviews.php'; }
function rvData(): string { return (rvTest() ? (string) getenv('PEAK_REVIEWS_DATA') : '') ?: dirname(__DIR__, 3) . '/peak-reviews-data'; }
/** one call to the server tool: its JSON answer, or an error */
function rvRun(array $args, string $stdin = ''): array {
    $tool = rvTool(); if (!is_file($tool)) return ['ok' => false, 'error' => 'Review replies aren’t set up on this server yet.'];
    $p = @proc_open(array_merge([deskPhp(), $tool], $args), [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    if (!is_resource($p)) return ['ok' => false, 'error' => 'Review replies couldn’t start. Try again.'];
    fwrite($pipes[0], $stdin); fclose($pipes[0]); $out = (string) stream_get_contents($pipes[1]); $err = (string) stream_get_contents($pipes[2]); fclose($pipes[1]); fclose($pipes[2]); proc_close($p);
    $lines = array_values(array_filter(explode("\n", trim($out)), 'strlen')); $j = $lines ? json_decode((string) end($lines), true) : null;
    if (!is_array($j)) { error_log('peak review replies: ' . mb_substr($err . ' ' . $out, 0, 300)); return ['ok' => false, 'error' => 'Review replies hit a problem. Try again.']; }
    return $j;
}
/** the home tile's counts (counts.json, written by the server tool: numbers only), or null */
function rvCountsHome(): ?array {
    $f = rvData() . '/counts.json'; $j = is_file($f) ? json_decode((string) @file_get_contents($f), true) : null;
    return is_array($j) && isset($j['waiting']) ? ['waiting' => (int) $j['waiting'], 'low' => (int) ($j['low'] ?? 0), 'perm' => !empty($j['perm'])] : null;
}
function rvId(array $b): string { $id = (string) ($b['id'] ?? ''); if (!preg_match('/^[a-f0-9]{16}$/', $id)) fail('No such review.', 404); return $id; }
function rvText(array $b): string { $t = trim(str_replace("\r\n", "\n", (string) ($b['text'] ?? ''))); if ($t === '') fail('Write a reply first.'); if (mb_strlen($t) > 4000) fail('That reply is too long for Google (4,000 characters).'); return $t; }
function rvAnswer(array $r): array {
    if (!empty($r['ok'])) return $r;
    $code = ['permission' => 409, 'replied' => 409, 'gone' => 410, 'ticket' => 403][(string) ($r['why'] ?? '')] ?? 400;
    http_response_code($code);
    return ['ok' => false, 'error' => (string) ($r['error'] ?? 'That didn’t work.')] + (isset($r['why']) ? ['why' => (string) $r['why']] : []);
}
function rvAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (!rvMay($ME) || defined('DESK_VIA')) fail('Review replies are Matthew’s own.', 403);
    if ($action === 'rvlist') { $r = rvRun(['list']); return rvAnswer($r) + ['look' => rvLooker($ME)]; }
    if (!$isPost) fail('POST required', 405);
    if (rvLooker($ME) || !rvOwner($ME) || defined('DESK_VIEWER')) fail('This account only looks, so nothing is saved or posted.', 403);
    if (trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? '')) !== '') fail('You are looking at someone else’s desk: review replies are saved and posted only as yourself.', 403);
    $id = rvId($body);
    if ($action === 'rvsave') return rvAnswer(rvRun(['save', $id], rvText($body)));
    if ($action === 'rvskip') return rvAnswer(rvRun(['skip', $id, '--by=' . $ME]));
    if ($action === 'rvunskip') return rvAnswer(rvRun(['unskip', $id]));
    if ($action === 'rvredraft') return rvAnswer(rvRun(['redraft', $id], mb_substr(trim((string) ($body['note'] ?? '')), 0, 500)));
    if ($action === 'rvpost') {
        $text = rvText($body);
        if (empty($body['approve'])) fail('Tap Approve & post to post it.');
        $d = rvData() . '/tickets'; if (!is_dir($d)) @mkdir($d, 0700, true);
        $n = bin2hex(random_bytes(16)); $f = $d . '/' . $n . '.json';
        $js = json_encode(['hid' => $id, 'sha' => hash('sha256', $text), 'by' => $ME, 'at' => time()]);
        if (file_put_contents($f, $js) !== strlen($js)) fail('Couldn’t get it ready to post. Try again.', 500);
        @chmod($f, 0600);
        $r = rvRun(['post', $id, $n], $text); @unlink($f);
        return rvAnswer($r);
    }
    fail('Unknown action.', 404);
}
