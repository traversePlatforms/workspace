<?php
declare(strict_types=1);
/* The numbers bubbles on the Traverse, Sixfold and Surge homes (12 Dec 2026, Matthew: "Same with the peak numbers bubble we have, can we make a
   number bubble for all of the business, and include all the number we pull from data just like we do with peak"). The part of each company's
   numbers that this server already holds in files, read only (nothing here writes any app's data), each with where it comes from and as of when:
     Posts      each company's Posts app (state.json): drafts waiting for an OK, approved and waiting for their time, published in the last 30
                days, published in all (Sixfold: social posts and newsletter issues apart)
     Prospects  the Traverse Prospect Desk (seed.json + events.log): companies on the desk, emails sent (all, last 7 days), companies emailed,
                waiting in the send queue, bounced, companies added from the website and finders, marked customer
     Clients    Traverse's client list (traverse-shared/clients/registry.json): clients signed up and live through the website's checkout
     Website    traverseplatforms.com is paused (503) since 10 Dec until Matthew says put it back up (said here, not counted)
   The Sixfold app's own figures (Stats page, ads, Square) and Peak's come to the page from those apps under the viewer's own sign-in, not from
   here. Never estimated: a source that can't be read is left out (null), never 0. No names, emails or amounts per person.
   Only for Matthew's one sign-in (owner-signin/owner.php); anyone else gets 401. Live at /home-bb5624/api/numbers.php (assistant/home/deploy.sh). */
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow'); header('X-Content-Type-Options: nosniff');
date_default_timezone_set('America/Denver');
$TEST = in_array(PHP_SAPI, ['cli', 'cli-server'], true);
$SITE = ($TEST ? (string) getenv('HOME_SITE') : '') ?: dirname(__DIR__, 3);
$ownF = ($TEST ? (string) getenv('OWNER_SIGNIN') : '') ?: $SITE . '/owner-signin/owner.php';
if (is_file($ownF)) require_once $ownF;
if (!function_exists('ownAnchor') || ownAnchor('home-bb5624') === null) { http_response_code(401); exit('{"ok":false,"signin":true}'); }

function nmJson(string $f) { $s = @file_get_contents($f); if ($s === false) return null; $j = json_decode($s, true); return is_array($j) ? $j : null; }
function nmAsOf(string $f): string { $t = @filemtime($f); return $t ? date('Y-m-d H:i', $t) : ''; }
function nmFig($n, string $l, string $k = ''): array { return ['n' => $n, 'l' => $l] + ($k !== '' ? ['k' => $k] : []); }
/* one Posts app's counts; $type: only posts of that type ('newsletter'), or all but newsletters ('-newsletter') */
function nmPosts(string $dir, string $client, string $type = ''): ?array {
    if (!is_dir($dir)) return null;
    $f = $dir . '/state.json'; $S = is_file($f) ? nmJson($f) : ['posts' => []]; if (!is_array($S)) return null;
    $o = ['draft' => 0, 'approved' => 0, 'pub30' => 0, 'pub' => 0]; $since = time() - 30 * 86400;
    foreach ((array) ($S['posts'] ?? []) as $p) {
        if (!is_array($p) || ($p['client'] ?? '') !== $client) continue;
        $t = (string) ($p['type'] ?? ''); if ($type === 'newsletter' && $t !== 'newsletter') continue; if ($type === '-newsletter' && $t === 'newsletter') continue;
        $st = (string) ($p['status'] ?? '');
        if ($st === 'draft') $o['draft']++; elseif ($st === 'approved') $o['approved']++;
        elseif ($st === 'published') { $o['pub']++; if ((int) ($p['at'] ?? 0) >= $since) $o['pub30']++; }
    }
    return $o + ['asOf' => is_file($f) ? nmAsOf($f) : date('Y-m-d H:i')];
}
function nmPostsGroup(?array $P, string $src, string $href, string $what = 'posts'): ?array {
    if (!$P) return null;
    return ['src' => $src, 'href' => $href, 'asOf' => $P['asOf'], 'figs' => [
        nmFig($P['draft'], 'Drafts waiting for an OK'), nmFig($P['approved'], 'Approved, waiting for their time'),
        nmFig($P['pub30'], 'Published, last 30 days'), nmFig($P['pub'], 'Published in all')]];
}
/* the Prospect Desk: events.log replayed for counts only */
function nmProspects(string $dir): ?array {
    $f = $dir . '/events.log'; $fh = @fopen($f, 'r'); if (!$fh) return null;
    $seed = nmJson($dir . '/seed.json'); $base = is_array($seed['leads'] ?? null) ? count($seed['leads']) : null;
    $added = []; $sentN = 0; $sent7 = 0; $emailed = []; $bounced = []; $st = []; $since7 = time() - 7 * 86400;
    while (($line = fgets($fh)) !== false) {
        if (!preg_match('/"t":"(sent|lead|bounce|status)"/', $line)) continue;
        $r = json_decode($line, true); if (!is_array($r)) continue; $id = (string) ($r['id'] ?? ''); if ($id === '') continue;
        switch ($r['t'] ?? '') {
            case 'sent': $sentN++; $emailed[$id] = 1; if ((int) ($r['at'] ?? 0) >= $since7) $sent7++; break;
            case 'lead': $added[$id] = 1; break;
            case 'bounce': $bounced[$id] = 1; break;
            case 'status': $st[$id] = (string) ($r['status'] ?? ''); break;
        }
    }
    fclose($fh);
    $q = nmJson($dir . '/queue.json'); $cust = count(array_filter($st, fn($s) => $s === 'customer'));
    $figs = [];
    if ($base !== null) $figs[] = nmFig($base + count($added), 'Companies on the desk');
    $figs[] = nmFig(count($emailed), 'Companies emailed');
    $figs[] = nmFig($sentN, 'Emails sent in all');
    $figs[] = nmFig($sent7, 'Emails sent, last 7 days');
    if (is_array($q)) $figs[] = nmFig(count($q), 'Waiting in the send queue');
    $figs[] = nmFig(count($bounced), 'Companies whose email bounced');
    $figs[] = nmFig(count($added), 'Companies added since the first list');
    $figs[] = nmFig($cust, 'Marked customer');
    return ['src' => 'Prospect Desk', 'href' => '/prospects-47bfe6/', 'asOf' => nmAsOf($f), 'figs' => $figs];
}
$o = ['ok' => true, 'asOf' => date('Y-m-d H:i'), 'co' => []];
/* Sixfold: its Posts app (Matthew's newsletter approvals; social posts) */
$six = []; $P = nmPosts($SITE . '/post-calendar-data', 'sixfold', '-newsletter');
if ($g = nmPostsGroup($P, 'Marketing Calendar (Sixfold 365, Facebook and Instagram)', '/posts-ab8c57/')) $six[] = $g;
$N = nmPosts($SITE . '/post-calendar-data', 'sixfold', 'newsletter');
if ($N) $six[] = ['src' => 'Newsletter (Sixfold’s Marketing Calendar)', 'href' => '/posts-ab8c57/', 'asOf' => $N['asOf'], 'figs' => [nmFig($N['draft'], 'Issues waiting for your OK'), nmFig($N['approved'], 'Approved, waiting to send'), nmFig($N['pub'], 'Issues sent in all')]];
$o['co']['sixfold'] = $six;
/* Traverse: the Prospect Desk, clients, Posts, the website's state */
$tr = [];
if ($g = nmProspects($SITE . '/traverse-prospects-data')) $tr[] = $g;
$rf = $SITE . '/traverse-shared/clients/registry.json'; $R = nmJson($rf);
if (is_array($R) && is_array($R['clients'] ?? null)) {
    $live = count(array_filter($R['clients'], fn($c) => is_array($c) && !empty($c['live'] ?? true)));
    $tr[] = ['src' => 'Traverse client list (website sign-ups and Stripe checkout)', 'href' => '', 'asOf' => nmAsOf($rf), 'figs' => [nmFig($live, 'Clients signed up through the website')],
        'note' => 'Sixfold, the Houston test and the demo installs are set up by hand and are not in this count.'];
}
if ($g = nmPostsGroup(nmPosts($SITE . '/post-calendar-traverse-data', 'traverse'), 'Marketing Calendar (Traverse)', '/posts-b7bd0e/')) $tr[] = $g;
$o['co']['traverse'] = $tr;
$o['site'] = ['traverse' => ['paused' => true, 'since' => '2026-12-10', 'note' => 'traverseplatforms.com is paused (its pages answer “back soon”) since 10 Dec, until you put it back up. The apps and legal pages stay up. Site stats count the public pages only, so expect few or no visits until it reopens.']];
/* Surge: its Posts app. LinkedIn and Facebook numbers are not pulled (left out). Site stats are their own card. */
$su = [];
if ($g = nmPostsGroup(nmPosts($SITE . '/post-calendar-surge-data', 'surge'), 'Marketing Calendar (Surge)', '/posts-5b27dc/')) { $g['note'] = 'Surge’s Facebook and Instagram posting is on hold until its Facebook page ownership is sorted.'; $su[] = $g; }
$o['co']['surge'] = $su;
echo json_encode($o, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
