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

/* 11 Dec 2026, late: Zenith & Sky Vending's v8 now runs through the desk (proposal d12b4b55a8e, its agreement of its own), so the page shows it
   from the desk's own files; the hand-kept v7 entry that stood here ("Waiting on Brandon") is gone, so it is not listed twice. */
return [
];
