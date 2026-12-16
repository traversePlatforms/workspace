<?php
declare(strict_types=1);
/* The post calendar's door to a company's own newsletter sender (2026-12-12, Matthew: "can we move news letters to the post calendar instead
 * of in the sixfold app. All newletters should be into the post calendars that way we can approve it similiarly to a post").
 * Command line only, beside lib.php in post-calendar-tools/. Posts never sends an email itself: it asks the company's app, which keeps its own
 * list, unsubscribes, mailbox, postal address and once-only logs (for Sixfold 365: public_html/api/rounds.php, action nlpost).
 *   php nl-bridge.php <the app's api file> info|preview|handoff|status   < {json}
 * Prints the app's one JSON answer ({"ok":false,"error":...} when it refuses). lib.php pcNlCall runs it; nothing here decides anything. */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
@ini_set('memory_limit', '768M');
$api = (string) ($argv[1] ?? ''); $op = (string) ($argv[2] ?? '');
$fail = function (string $m) { echo json_encode(['ok' => false, 'error' => $m], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); exit(1); };
if (!in_array($op, ['info', 'preview', 'handoff', 'status'], true)) $fail('unknown op');
$json = (string) stream_get_contents(STDIN);
if (json_decode($json, true) === null && trim($json) !== '') $fail('bad input');
/* 16 Dec 2026: Peak's sender is Outbox's Peak workspace (public_html/outbox-092b0f/auto/posts-nl.php, oaPostsNl): the same four questions */
if (preg_match('#/auto/posts-nl\.php$#', '/' . ltrim($api, '/')) && is_file($api)) {
    $r = null; ob_start();
    try { require realpath($api); $r = oaPostsNl($op, (array) (json_decode($json, true) ?: [])); } catch (Throwable $e) { $r = ['ok' => false, 'error' => 'the sender stopped: ' . $e->getMessage()]; }
    ob_end_clean();
    if (!is_array($r)) $fail('no answer from the sender');
    echo json_encode($r, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit(empty($r['ok']) ? 1 : 0);
}
if (!preg_match('#/(rounds|[a-z0-9-]*-rounds)\.php$#', '/' . ltrim($api, '/')) || !is_file($api)) $fail('no newsletter sender at that path');
final class SixfoldOut extends Exception { public array $body; public function __construct(array $b) { parent::__construct('out'); $this->body = $b; } }
define('SIXFOLD_CLI', true);
$_REQUEST = ['action' => 'nlpost', 'op' => $op, 'json' => $json]; $_GET = $_REQUEST; $_SERVER['REQUEST_METHOD'] = 'GET';
$r = null;
ob_start();
try { require realpath($api); } catch (SixfoldOut $e) { $r = $e->body; } catch (Throwable $e) { $r = ['ok' => false, 'error' => 'the sender stopped: ' . $e->getMessage()]; }
ob_end_clean();
if (!is_array($r)) $fail('no answer from the sender');
echo json_encode($r, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
exit(empty($r['ok']) ? 1 : 0);
