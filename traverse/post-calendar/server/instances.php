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
                   'ads' => ['account' => 'act_1188880533429803'],
                   /* 2026-12-16 (Matthew: "yes build the newsletter sender for peak. Also add the ability for her to add html as an option"): Peak's
                      newsletters go through Outbox's Peak workspace (its list, unsubscribes, suppression and Amazon SES; posts-nl.php). html: the
                      "Paste HTML" choice is offered. approvers: who may approve a Peak newsletter besides Matthew (Matthew 16 Dec: "let cammie
                      approve peak newsletters herself"); her own sign-in only (the Peak home's full level), never a view-as or J.A.R.V.I.S. */
                   'newsletter' => ['api' => 'public_html/outbox-092b0f/auto/posts-nl.php', 'label' => 'Peak\'s Emails app (the Peak list in Outbox, sent by Amazon SES)', 'html' => true, 'drive' => 'peak-design-drive', 'tab' => true, 'lists' => ['league' => 'Likely league players (from CourtReserve: league, tournament, rated and frequent players; the tiers Matthew picked)'],
                                    'approvers' => ['Cammie', 'Tyler'],   /* 30 Dec 2026: Tyler too (Matthew: "full control like cammie has") */
                                    'list' => 'Everyone in CourtReserve opted in to marketing email, less anyone unsubscribed, bounced, complained or on the do-not-contact list (Patch and CourtReserve opt-outs); staff and test accounts left out; one email per address. Never sponsor or expo leads.']],
    'traverse' => ['public' => 'posts-b7bd0e', 'data' => 'post-calendar-traverse-data', 'name' => 'Traverse'],
];
