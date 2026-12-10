<?php
/* Design studio DEMO (10 Dec 2026). Cammie (Peak's marketing) asked for a graphic-design builder: chat to J.A.R.V.I.S., get social posts and
   flyers in Peak's brand kit (Cyan #23C5E2, Navy #1F3D67, the logos unaltered), real photos only (uploaded, or named from Peak's Drive), export
   in many sizes, a library with folders, and Send to Posts. Matthew 10 Dec: "Build me a demo first and let me look at it visually and then we
   can decide on a full push."
   What this is: the page design/ in the Peak app and one action, dsdemo, which hands the page its made-up sample library (designs and folders,
   no real member, no real photo, nothing read from Drive or Posts). The chat on the page is scripted; uploads stay in the browser; the
   exports are made in the browser; Send to Posts only explains what it would do. Nothing is stored, sent or posted.
   Who: Matthew alone (his own sign-in, IN_OWNER), by his standing rule of 10 Dec ("all the build that are complete with cammie and tyler keep
   hidden until I can review it myself"): a tile on his Peak home only; everyone else (Cammie, Tyler, Brandon, Scott, Claude Check) 403 and
   no tile. Never through J.A.R.V.I.S. (php desk.php as), never while he sees through someone's eyes (X-View-As). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const DS_ACTIONS = ['dsdemo'];

function dsMay(string $me): bool { return function_exists('inIsOwner') && inIsOwner($me) && $me !== 'Claude Check'; }

/** the made-up library: Cammie's designs (Matthew sees them) and Matthew's own (Cammie never would). Photos are stand-in pictures drawn by
    the page (s1..s6), never a member and never AI-made */
function dsSample(): array {
    $d = fn(string $id, string $who, string $folder, string $name, string $tpl, string $size, array $txt, string $photo, string $when, string $from) =>
        ['id' => $id, 'owner' => $who, 'folder' => $folder, 'name' => $name, 'tpl' => $tpl, 'size' => $size, 'txt' => $txt, 'photo' => $photo, 'updated' => $when, 'photoFrom' => $from];
    return [
        'folders' => [
            ['id' => 'f-events', 'owner' => 'Cammie', 'name' => 'Events'], ['id' => 'f-classes', 'owner' => 'Cammie', 'name' => 'Classes & clinics'],
            ['id' => 'f-print', 'owner' => 'Cammie', 'name' => 'Front desk print'], ['id' => 'f-mine-spons', 'owner' => 'Matthew', 'name' => 'Sponsor pitches'],
            ['id' => 'f-mine-tests', 'owner' => 'Matthew', 'name' => 'Ideas'],
        ],
        'designs' => [
            $d('d1', 'Cammie', 'f-events', 'Glow Ball night (sample)', 'event', 'ig-square', ['kicker' => 'Friday night', 'head' => 'Glow Ball Doubles', 'sub' => 'Neon paddles, glow balls, a DJ on court 6', 'details' => 'Sample date · 7–10 pm · All levels'], 's2', '2026-12-09T16:20', 'drive'),
            $d('d2', 'Cammie', 'f-events', 'Glow Ball story (sample)', 'event', 'story', ['kicker' => 'Friday night', 'head' => 'Glow Ball Doubles', 'sub' => 'Neon paddles, glow balls, a DJ on court 6', 'details' => 'Sample date · 7–10 pm · All levels'], 's2', '2026-12-09T16:31', 'drive'),
            $d('d3', 'Cammie', 'f-classes', 'Intro clinic post (sample)', 'split', 'ig-portrait', ['kicker' => 'New to pickleball?', 'head' => 'Learn to Play', 'sub' => 'A friendly first hour with a Peak coach. Paddles provided.', 'details' => 'Sample times · Book at the front desk'], 's1', '2026-12-08T11:05', 'upload'),
            $d('d4', 'Cammie', 'f-classes', 'Drill night slide (sample)', 'slide', 'slide', ['kicker' => 'Every Tuesday', 'head' => 'Drill Night', 'sub' => 'Dinks, drops and resets with a coach', 'details' => 'Sample times · Courts 1–4'], 's4', '2026-12-07T09:40', 'drive'),
            $d('d5', 'Cammie', 'f-print', 'Winter league flyer (sample)', 'flyer', 'letter', ['kicker' => 'Winter league', 'head' => 'Doubles League Sign-ups', 'sub' => 'Eight weeks of matched play, every level welcome.', 'details' => "Sign up at the front desk\nTeams placed by rating\nSample start date"], 's3', '2026-12-06T14:12', 'drive'),
            $d('d6', 'Cammie', '', 'Thank-you card (sample)', 'statement', 'ig-square', ['kicker' => 'Thank you', 'head' => 'Thank you for a great year on the courts', 'sub' => 'See you in the new year', 'details' => ''], 's5', '2026-12-05T10:00', 'upload'),
            $d('d7', 'Matthew', 'f-mine-spons', 'Sponsor wall idea (sample)', 'statement', 'fb', ['kicker' => 'Partner with Peak', 'head' => 'Your brand, courtside', 'sub' => 'Sponsorship packages for local businesses', 'details' => ''], 's6', '2026-12-09T20:10', 'upload'),
            $d('d8', 'Matthew', 'f-mine-tests', 'Open house slide (sample)', 'slide', 'slide', ['kicker' => 'Open house', 'head' => 'Come Play at Peak', 'sub' => 'Tours, demo courts and coffee', 'details' => 'Sample date · 10 am–2 pm'], 's1', '2026-12-10T08:15', 'drive'),
        ],
        'driveFolders' => [   /* how the Peak Drive picker would read: folder names in the shared Drive (stand-in photos in the demo) */
            ['path' => 'Peak Brand & Marketing Library > Event photos', 'photos' => ['s2', 's4']],
            ['path' => 'Peak Brand & Marketing Library > Courts & facility', 'photos' => ['s1', 's3', 's6']],
            ['path' => 'Peak Brand & Marketing Library > Classes', 'photos' => ['s5']],
        ],
    ];
}

/** the page's call (desk.php sends ds* here from the page only; handleIn refuses them through php desk.php as) */
function dsAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (defined('DESK_VIA')) fail('The Design studio demo is Matthew’s own, from the page, never through J.A.R.V.I.S.', 403);
    if (defined('DESK_VIEWER') || trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? '')) !== '') fail('The Design studio demo opens on Matthew’s own sign-in only.', 403);
    if (!dsMay($ME)) fail('Not available on this account.', 403);
    if ($action === 'dsdemo') return ['ok' => true, 'demo' => true, 'me' => $ME, 'view' => 'owner'] + dsSample();
    fail('Unknown action.', 404);
    return [];
}
