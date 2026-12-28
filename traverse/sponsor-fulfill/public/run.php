<?php
/* The hourly run (command line only): php run.php. Reminders on the due day and J.A.R.V.I.S. flags for tasks FX_LATE_DAYS late (lib.php fxTick).
   Started by the cloud computer's timer fulfill-tick (traverse/sponsor-fulfill/ops/). */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/lib.php';
$r = fxTick();
echo 'fulfill tick ' . date('Y-m-d H:i') . ': reminders ' . $r['reminded'] . ', flagged ' . $r['flagged'] . "\n";
