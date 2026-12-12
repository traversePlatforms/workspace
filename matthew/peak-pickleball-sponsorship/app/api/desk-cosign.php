<?php
/* Contracts in the Peak app (10 Dec 2026, Matthew: "Add to the peak homedesk for tyler a way to view the contracts and whats pending and allow
   him to sign from the contract section. It show on the screen tell him x amount of contracts that he needs to sign... click on the homepage
   and it will bring him into a section where he can click and sign. Also should be a document section of all the completed contracts that we
   have signed from our end (my team with brandon)."). Why: the countersign email goes from the Traverse website's mailbox and landed in
   Tyler's junk, so he never found it. The email still goes (desk-contracts.php ctAskCountersign, now with "Or sign in the Peak app").
   The page is contracts/ in the Peak app, opened from its home tile (desk-qr.php homeTiles; the count on it and, when it is theirs, in the
   summary card). Three lists, from the desk's own contracts (desk-contracts.php, contracts.json and deals.json):
   - To sign: the sponsor signed and it waits on Peak's countersigner (state countersign). Each person sees the ones waiting on THEM (csWho
     is them: ccIsMe, by the countersigner's name or email); Matthew sees all, each labelled with whose signature it waits on.
     Open & sign (ccopen, a POST) asks the server for that one contract's countersign link. The server gives it ONLY to the countersigner's
     own session: never through php desk.php as (DESK_VIA), never while Matthew sees through someone's eyes (DESK_VIEWER, X-View-As), never
     Claude Check, never for a contract waiting on someone else (Matthew included: no other person's token ever leaves the server). The page
     then goes to the existing countersign page (sign.php ?cs=) with via=app: that open is kept in csViews (marked app) as the email link's
     are, and the page links back here once it is signed.
   - Signed: every final agreement (state signed), newest first: company, the sponsor's signer, who countersigned and when (or "signed for
     Peak automatically"), term, amount, and View PDF: the stored contract-<cid>.pdf through ccpdf (signed in, the people below only, never a
     public path).
   - Out for signature: sent to the sponsor, not signed yet, the link neither expired nor voided (one per proposal, the newest): read only.
   Left out of all three: removed proposals (deal off), voided links, and test contracts (the company or the legal name has the word "test"
   or "sample" in it: matt test, Brandon test, Test Hormone Health LLC; a word, so "Contest" is not one).
   Who sees the page: Tyler (the Peak apps account), Matthew, and Peak's leads (PEAK_LEADS: Brandon and Scott Wilson, read only: Signed and
   Out, and To sign only where they are the countersigner; Matthew 8 Dec: "scott and brandons should be the same"). Nobody else: 403, no tile
   (Claude Check too). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const CC_ACTIONS = ['cclist', 'ccopen', 'ccpdf', 'ccteam', 'ccstart'];   /* ccstart: 11 Dec, late (the Operational Start Date, desk-ach.php achStartSet) */
/* 10 Dec .5 (Matthew: "all the build that are complete with cammie and tyler keep hidden until I can review it myself"): the team switch,
   peak-desk-data/contracts-team.json ({on, by, at}); missing = OFF. Off: Matthew alone has the tile, the "Contracts for you to sign" line
   and the page (Tyler, Brandon and Scott Wilson get no tile, no line and a 403), and the countersign email leaves out "Or sign in the Peak
   app: Contracts.". On: as built in .4. Only Matthew's own login reads and flips it (More, Settings); never through J.A.R.V.I.S. (php desk.php
   as), never with X-View-As, never Claude Check. */
const CC_TEAM_FILE = 'contracts-team.json';
const CC_WHO = ['Tyler', 'Matthew Sharpe', ...PEAK_LEADS];
/* 11 Dec 2026 (Matthew: "Give brandon Contracts at a glance. Give bria contracts at a glance. Give scott contracts at a glance ... I think
   contract and contracts at a glance should be combined. Dont give bria access to the pdfs though only brandon scott me and tyler should be
   able to see them"): ONE Contracts tile and page. The page is Peak contracts at a glance (/peak-numbers-7a33b1/, peak-numbers/index.php)
   with this file's To sign on top: every contract and where it stands, and the ones waiting on the viewer's own signature. The desk's own
   contracts/ page now only sends people there (the countersign email and the signing page's "Back to Contracts" still link to it).
   - CC_PAGE: who gets the tile and the page: Matthew, Tyler, Brandon Long, Scott Wilson and Bria, whatever the team switch says (his go today).
   - The signed PDFs (ccpdf): CC_WHO only (Matthew, Tyler, Brandon Long, Scott Wilson), also whatever the switch says; Bria gets 403 here and
     no View PDF on the page. Claude Check never.
   - Signing in the app (cclist, ccopen) is unchanged: CC_WHO, and for everyone but Matthew only while the team switch is On. */
const CC_PAGE = [...CC_WHO, 'Bria'];
const CC_PAGE_URL = '/peak-numbers-7a33b1/';
/* the countersigner's email per desk login, where the login's name is not the signer's full name (Tyler's account is "Tyler") */
const CC_EMAIL = ['tyler' => 'tylersomogye@peakpickleball.us', 'matthew sharpe' => 'matthewsharpe@peakpickleball.us', 'brandon long' => CT_SIGNER_EMAIL];

function ccTeamConf(): array { $j = jread(CC_TEAM_FILE, null); return is_array($j) ? $j : []; }
function ccTeamOn(): bool { return (ccTeamConf()['on'] ?? false) === true; }
function ccMay(string $me): bool { $m = strtolower(trim($me)); return $m !== '' && in_array($m, array_map(fn($n) => strtolower((string) $n), CC_WHO), true) && (ccOwner($me) || ccTeamOn()); }
function ccPage(string $me): bool { $m = strtolower(trim($me)); return $m !== '' && in_array($m, array_map(fn($n) => strtolower((string) $n), CC_PAGE), true); }
function ccPdfMay(string $me): bool { $m = strtolower(trim($me)); return $m !== '' && $me !== 'Claude Check' && in_array($m, array_map(fn($n) => strtolower((string) $n), CC_WHO), true); }
function ccOwner(string $me): bool { return function_exists('inIsOwner') && inIsOwner($me); }
/** is this person the one the contract waits on? (its countersigner, by name or by the email their login stands for) */
function ccIsMe(array $c, string $me): bool {
    $w = is_array($c['csWho'] ?? null) ? $c['csWho'] : []; $n = trim((string) ($w['name'] ?? '')); $e = strtolower(trim((string) ($w['email'] ?? '')));
    if ($n !== '' && strcasecmp($n, trim($me)) === 0) return true;
    $mine = CC_EMAIL[strtolower(trim($me))] ?? ''; return $mine !== '' && $e !== '' && $e === $mine;
}
/** a test contract: "test" or "sample" as a word in the company or the legal name */
function ccTest(array $c): bool {
    foreach ([(string) ($c['company'] ?? ''), (string) ($c['signed']['fields']['legal_name'] ?? ''), (string) ($c['fields']['legal_name'] ?? '')] as $s) if (preg_match('/\b(test|sample)\b/i', $s)) return true;
    return false;
}
/** the proposal version the contract was sent with: its total (cents), term and plan */
function ccTerms(array $c, array $D): array {
    $v = dlLast($D); foreach ((array) ($D['versions'] ?? []) as $x) if ((int) ($x['v'] ?? 0) === (int) $c['v']) $v = $x;
    $sch = array_values((array) ($v['schedule'] ?? []));
    return ['total' => (int) ($v['totals']['total'] ?? 0), 'months' => (int) ($v['months'] ?? 0), 'start' => (string) ($v['start'] ?? ''), 'plan' => (string) ($v['plan'] ?? ''), 'each' => isset($sch[1]) ? (int) $sch[1]['amount'] : 0];
}
/** the three lists for one person (no tokens, no file names, no emails, no IP or device) */
function ccList(string $me): array {
    $A = ctAll(); $deals = dlAll(); $owner = ccOwner($me); $to = []; $done = []; $out = [];
    foreach ($A['c'] as $c) {
        $D = $deals[(string) ($c['did'] ?? '')] ?? null; if (!$D || !empty($D['off']) || ccTest($c)) continue;
        $st = ctState($c); $s = (array) ($c['signed'] ?? []);
        $b = ['cid' => (string) $c['cid'], 'company' => (string) $c['company']] + ccTerms($c, $D);
        if ($st === 'countersign') {
            $mine = ccIsMe($c, $me); if (!$mine && !$owner) continue;
            $cv = array_values(array_filter((array) ($c['csViews'] ?? []), fn($v) => empty($v['bot'])));
            $to[] = $b + ['legal' => (string) ($s['fields']['legal_name'] ?? ''), 'signer' => (string) ($s['typed'] ?? ''), 'title' => (string) ($s['fields']['signer_title'] ?? ''), 'signedAt' => (int) ($s['at'] ?? 0),
                'who' => (string) ($c['csWho']['name'] ?? ''), 'mine' => $mine, 'opened' => count($cv), 'emailed' => !empty($c['csMail']['ok']) ? (int) $c['csMail']['at'] : 0];
        } elseif ($st === 'signed') {
            $k = (array) ($c['counter'] ?? []);
            $done[] = $b + ['legal' => (string) ($s['fields']['legal_name'] ?? ''), 'signer' => (string) ($s['typed'] ?? ''), 'title' => (string) ($s['fields']['signer_title'] ?? ''), 'signedAt' => (int) ($s['at'] ?? 0),
                'counter' => (string) ($k['name'] ?? ''), 'counterTitle' => (string) ($k['title'] ?? ''), 'counterAt' => (int) ($k['at'] ?? 0), 'auto' => !empty($k['auto']),
                'pdf' => !empty($c['pdf']) && is_file(dlDir() . '/' . $c['pdf'])];
        } elseif ($st === 'sent' && empty($D['signed'])) {
            $did = (string) $c['did']; if (isset($out[$did]) && $out[$did]['sent'] >= (int) $c['at']) continue;
            $out[$did] = $b + ['sent' => (int) $c['at'], 'by' => (string) ($c['by'] ?? ''), 'opened' => ctLastSeen($c) > 0, 'seen' => ctLastSeen($c), 'exp' => (int) $c['exp']];
        }
    }
    $out = array_values($out);
    usort($to, fn($x, $y) => $x['signedAt'] <=> $y['signedAt']);
    usort($done, fn($x, $y) => max($y['counterAt'], $y['signedAt']) <=> max($x['counterAt'], $x['signedAt']));
    usort($out, fn($x, $y) => $y['sent'] <=> $x['sent']);
    return ['toSign' => $to, 'signed' => $done, 'out' => $out];
}
/** the home screen's count: the agreements waiting on this person's signature (mine), and for Matthew all of them with whose they are */
function ccCount(string $me): array {
    $L = ccList($me)['toSign']; $mine = count(array_filter($L, fn($x) => $x['mine'])); $who = [];
    foreach ($L as $x) { $n = $x['who'] !== '' ? $x['who'] : 'Peak'; $who[$n] = ($who[$n] ?? 0) + 1; }
    return ['all' => count($L), 'mine' => $mine, 'who' => $who];
}
/** Open & sign: the countersign link of ONE contract, for its countersigner's own session only */
function ccOpen(array $b, string $me): array {
    if (defined('DESK_VIEWER')) fail('You are looking through someone else’s eyes: signing is only from their own sign-in.', 403);
    if ($me === 'Claude Check') fail('This account only looks.', 403);
    $cid = (string) ($b['cid'] ?? ''); $c = preg_match('/^c[0-9a-f]{10}$/', $cid) ? (ctAll()['c'][$cid] ?? null) : null; if (!$c) fail('No such contract.', 404);
    $D = dlAll()[(string) $c['did']] ?? null; if (!$D || !empty($D['off'])) fail(CT_REMOVED, 409);
    $st = ctState($c); if ($st !== 'countersign') fail($st === 'signed' ? 'It is already signed.' : 'This one is not waiting on Peak’s signature.', 409);
    if (!ccIsMe($c, $me)) fail('This one waits on ' . (trim((string) ($c['csWho']['name'] ?? '')) ?: 'someone else') . '’s signature, so only they can open it.', 403);
    dlLog(['t' => 'cc-open', 'cid' => $cid, 'by' => $me]);
    return ['ok' => true, 'url' => ctCsUrl($c) . '&via=app'];
}
/** View PDF: a final agreement's signed PDF, for the people on the page (the same contracts the Signed list shows) */
function ccPdf(string $cid): void {
    $c = preg_match('/^c[0-9a-f]{10}$/', $cid) ? (ctAll()['c'][$cid] ?? null) : null; $D = $c ? (dlAll()[(string) $c['did']] ?? null) : null;
    $f = $c ? (string) ($c['pdf'] ?? '') : '';
    if (!$c || !$D || !empty($D['off']) || ccTest($c) || ctState($c) !== 'signed' || $f === '' || !is_file(dlDir() . '/' . $f)) { http_response_code(404); header_remove('Content-Type'); header('Content-Type: text/plain; charset=utf-8'); echo 'Not found.'; exit; }
    ctStream(dlDir() . '/' . $f, 'Peak-sponsorship-agreement-' . preg_replace('/[^a-z0-9]+/i', '-', (string) (($c['signed']['fields']['legal_name'] ?? '') ?: $c['company'])));
}
/** the page's calls (desk.php sends cc* here from the page only; handleIn refuses them through php desk.php as) */
function ccAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (defined('DESK_VIA')) fail('Contracts in the Peak app are the person’s own, from the page, never through J.A.R.V.I.S.', 403);
    if ($action === 'ccteam') return ccTeamAction($isPost, $body, $ME);
    /* 11 Dec 2026, late: the Operational Start Date from Contracts (Tyler has no desk): Matthew, Tyler or Brandon Long, their own sign-in, whatever the team switch says */
    if ($action === 'ccstart') { if (!$isPost) fail('POST required', 405); if (defined('DESK_VIEWER') || $ME === 'Claude Check') fail('Set it from your own sign-in.', 403);
        $x = achStartSet((string) ($body['did'] ?? ''), (string) ($body['day'] ?? ''), $ME); if (isset($x['error'])) fail((string) $x['error'], (int) ($x['code'] ?? 400)); return $x; }
    /* 11 Dec: the signed PDFs for Matthew, Tyler, Brandon and Scott Wilson, switch or not; never Bria (she sees where each one stands only) */
    if ($action === 'ccpdf') { if (!ccPdfMay($ME)) fail('The signed agreements are for Matthew, Tyler, Brandon and Scott Wilson.', 403); ccPdf((string) ($_GET['cid'] ?? '')); }
    if (!ccMay($ME)) fail('Contracts are for Tyler, Matthew, Brandon and Scott Wilson.', 403);
    if ($action === 'cclist') { $L = ccList($ME); if (defined('DESK_VIEWER')) foreach ($L['toSign'] as &$x) $x['mine'] = false; unset($x);
        return ['ok' => true, 'me' => $ME, 'owner' => ccOwner($ME), 'viewing' => defined('DESK_VIEWER')] + $L; }
    if (!$isPost) fail('POST required', 405);
    if ($action === 'ccopen') return ccOpen($body, $ME);
    fail('Unknown action.', 404);
    return [];
}
/** the team switch (10 Dec .5): Matthew's own login reads and flips it; nobody else, never through J.A.R.V.I.S., never with X-View-As */
function ccTeamAction(bool $isPost, array $body, string $ME): array {
    if (!ccOwner($ME) || $ME === 'Claude Check' || defined('DESK_VIA') || defined('DESK_VIEWER') || trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? '')) !== '')
        fail('Only Matthew opens Contracts to Peak’s team, on his own login.', 403);
    if ($isPost) {
        if (!array_key_exists('on', $body) || !is_bool($body['on'])) fail('On or off?');
        $js = json_encode(['on' => $body['on'], 'by' => $ME, 'at' => time()]); $f = DATA_DIR . '/' . CC_TEAM_FILE; $t = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if (file_put_contents($t, $js) !== strlen($js) || !@chmod($t, 0600) || !rename($t, $f)) { @unlink($t); fail('Not saved.', 500); }
        dlLog(['t' => 'cc-team', 'on' => $body['on'], 'by' => $ME]);
    }
    $c = ccTeamConf();
    return ['ok' => true, 'on' => ($c['on'] ?? false) === true, 'by' => (string) ($c['by'] ?? ''), 'at' => (int) ($c['at'] ?? 0), 'who' => array_values(array_filter(CC_WHO, fn($n) => $n !== IN_OWNER))];
}
