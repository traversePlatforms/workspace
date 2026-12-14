<?php
/* One post calendar per company (2026-12-09, Matthew: "build out one post app for each company and one email app for each company. Rather
 * than having the ability to switch between them inside the app itself"). Every company has its own page (public_html/<public>/), its own
 * data folder (state, accounts, sessions, history, tokens) and its own runner pass; the code (post-calendar-tools/) is shared. An app only
 * ever shows, changes or publishes its own company's client (lib.php PC_COMPANY), whoever signs in, Matthew included.
 *   sixfold   the original calendar (Jen's sign-in, the request watcher, jen-learn) kept its address and its data folder
 *   surge, peak, traverse   new addresses on 9 Dec 2026; Surge's and Peak's posts were moved out of the original state into their own
 * The J.A.R.V.I.S. chat stays one log for all four (post-calendar-data/jarvis/, which the watchers read); each conversation carries the app
 * it was written in and each app shows only its own (jv-lib.php jvTicketApp). Goes up beside lib.php; returns the list, never a page. */
if (!defined('PC')) { http_response_code(404); exit; }
return [
    'sixfold'  => ['public' => 'posts-ab8c57', 'data' => 'post-calendar-data',          'name' => 'Sixfold 365',
                   /* 2026-12-12: its newsletter is approved here and sent by the field app's own newsletter code (newsletter.php, nl-bridge.php) */
                   'newsletter' => ['api' => 'public_html/api/rounds.php', 'label' => 'the Sixfold 365 newsletter (the 365 mailbox, hello@365aeration.com)']],
    'surge'    => ['public' => 'posts-5b27dc', 'data' => 'post-calendar-surge-data',    'name' => 'Surge'],
    'peak'     => ['public' => 'posts-9f88b1', 'data' => 'post-calendar-peak-data',     'name' => 'Peak Pickleball',
                   /* 2026-12-14 (Matthew: "yes build it for peak, only i can start spending"): ads from the calendar (ads.php); Peak's own ad account */
                   'ads' => ['account' => 'act_1188880533429803']],
    'traverse' => ['public' => 'posts-b7bd0e', 'data' => 'post-calendar-traverse-data', 'name' => 'Traverse'],
];
