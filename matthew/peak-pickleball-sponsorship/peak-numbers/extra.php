<?php
/* Peak contracts at a glance: the contracts the Peak desk does NOT track (it tracks sponsor proposals and their agreements only).
   Edit by hand when one moves (Matthew or J.A.R.V.I.S.), then upload with deploy.sh beside this file. Read only by index.php; opened on its
   own it prints nothing (a 404).
   Each entry: company, contact, what, value (words), cents (money TO Peak over the term for the totals, or null to leave it out of them),
   stage (sent | waiting | countersign | signed | live | draft), label (the stage in words), waiting (who it waits on), last (Y-m-d, the
   last thing that happened), lastWhat (what it was), next (the next step), steps (0-5: drafted, sent, they signed, Peak signed, paid),
   peak (true: the next move is Peak's, so it sorts to the top), src (where the facts come from, shown small). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

return [
    [
        'company' => 'Zenith & Sky Vending',
        'contact' => 'Akash',
        'what' => 'Vending placement agreement: up to 4 machines plus their MediaLink screens, 1 year',
        'value' => 'They pay Peak $2,400 up front for months 1-3, then $1,000 a month, plus a 5% share (how the 5% works is in dispute)',
        'cents' => null,
        'stage' => 'waiting',
        'label' => 'Waiting on Brandon',
        'waiting' => 'Brandon',
        'last' => '2026-12-10',
        'lastWhat' => 'Zenith pushed back on v7 (sent to them 10 Dec, 2:42 pm). They say it differs from what they agreed with Brandon and will not sign it as written.',
        'next' => 'Brandon answers the open points: the 5% (sales from day 1, or their profit version), screen money (50/50 or theirs), the cap of 4 machines, notice and placement, tenants, service times, early exit. Then Matthew makes v8 for Akash. Tyler or Scott signs for Peak at the end.',
        'steps' => 2,
        'peak' => true,
        'src' => 'v7 sent 10 Dec; Akash’s reply 10 Dec, 8:13 pm',
    ],
];
