<?php
/* owner-test.mjs's stand-in for a web request where php cannot listen on a port (the shared host): runs one app script as if a browser asked.
 *   php cli-req.php <public_html> <GET|POST> <path?query> <cookies as JSON> [form body]
 * Prints the status on the first line, then the body. Headers (and so Set-Cookie) are not seen on the command line. */
[, $root, $method, $uri, $ck] = $argv; $body = (string) ($argv[4 + 1] ?? '');
$path = (string) parse_url($uri, PHP_URL_PATH); $q = (string) parse_url($uri, PHP_URL_QUERY);
$script = str_ends_with($path, '/') ? $path . 'index.php' : $path; $file = $root . $script;
$_SERVER = ['REQUEST_METHOD' => $method, 'REQUEST_URI' => $uri, 'SCRIPT_NAME' => $script, 'SCRIPT_FILENAME' => $file, 'PHP_SELF' => $script,
    'HTTPS' => 'on', 'HTTP_HOST' => 'traverseplatforms.com', 'REMOTE_ADDR' => '127.0.0.1', 'REQUEST_TIME' => time(), 'CONTENT_TYPE' => 'application/x-www-form-urlencoded'] + $_SERVER;
parse_str($q, $_GET); parse_str($body, $_POST); $_COOKIE = (array) json_decode($ck, true); $_REQUEST = $_GET + $_POST;
$argv = [$file]; $argc = 1; $_SERVER['argv'] = $argv;
register_shutdown_function(function () { $b = (string) ob_get_clean(); fwrite(STDOUT, (http_response_code() ?: 200) . "\n" . $b); });
ob_start(); chdir(dirname($file));
require $file;
