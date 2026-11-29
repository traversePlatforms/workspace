<?php
/* sixfoldcolorado.com/api/submit.php since 29 Nov 2026 (code review; Matthew: "switch it to what you think is best").
   The domain has only forwarded to 365aeration.com since 23 Oct, and no page posts here any more, but the old contact-form
   handler (submit.php beside this file in the repo) was still on the server and still took posts. This is what the server
   runs in its place, uploaded AS api/submit.php: it reads nothing, saves nothing and sends nothing.
   A person who opens the address is forwarded to the site; anything else is told the form is gone.
   The handler it replaced is kept on the server in ~/upload-backups/sixfold-api-submit.before-retire-20261129.php. */
declare(strict_types=1);
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
$m = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($m === 'GET' || $m === 'HEAD') { header('Location: https://365aeration.com/', true, 301); exit; }
http_response_code(410);
header('Content-Type: text/plain; charset=utf-8');
echo "This form has moved. Please use https://365aeration.com/ or call or text (720) 830-4553.\n";
