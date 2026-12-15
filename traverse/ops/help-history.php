<?php
/* J.A.R.V.I.S. remembers a person's own earlier chats in the Sixfold app and the client installs (2026-12-15, Matthew: "can you make it so
   that jarvis retains the conversations with people so it remembers what people says"). Lives on the server as sixfold-tools/help-history.php,
   beside help-next.php; the cloud watcher (help-watch-cloud.sh, history_of) runs it over SSH before a session. Prints the "Your earlier
   conversations with <name>" section for the ticket's writer (their own conversations only, in this app only), or nothing. Read only.
   The rules and the limits are shared with the other apps: jv-tools/jv-history.php (shared/jv-chat/jv-history.php in the repo).
   php help-history.php <ticket id> [--install=c-<slug>] */
if (PHP_SAPI !== 'cli') exit;
final class SixfoldOut extends Exception { public array $body; public function __construct(array $b) { parent::__construct('out'); $this->body = $b; } }
define('SIXFOLD_CLI', true);
$_REQUEST = $_GET = ['action' => 'none']; $_SERVER['REQUEST_METHOD'] = 'GET';
$hId = (string) ($argv[1] ?? '');
if (!preg_match('/^h[0-9]{14}[0-9a-f]{4}$/D', $hId)) { fwrite(STDERR, "usage: php help-history.php <ticket id> [--install=c-<slug>]\n"); exit(2); }
$hInst = ''; foreach ($argv as $a0) if (preg_match('/^--install=(c-[a-z0-9-]{1,40})$/D', $a0, $m0)) $hInst = $m0[1];
$hSite = getenv('HOME') . '/www/traverseplatforms.com';
$hApi = (string) (getenv('HELP_API') ?: $hSite . '/public_html/api/' . ($hInst !== '' ? $hInst . '-rounds.php' : 'rounds.php'));   /* HELP_API: tests */
if (!is_file($hApi)) { fwrite(STDERR, "no such app\n"); exit(2); }
try { require $hApi; } catch (SixfoldOut $e) { }
require_once (string) (getenv('JVH_LIB') ?: $hSite . '/jv-tools/jv-history.php');
echo jvhHistory(helpAll(), $hId, $hInst !== '' ? $hInst : 'sixfold', null, time(), new DateTimeZone(appTz()));
