<?php
/* Peak Sponsor Desk: Suggested, the review queue for the automatic lead finders (2026-12-04, Brandon via Matthew: reach local businesses
   that already market locally).
   The finders (tools/finders/ on the cloud J.A.R.V.I.S. machine: the sponsor-page watcher and the news reader, daily 6:15 am) hand their
   finds to `php desk.php adseen-auto`, which since 4 Dec files each one here, in suggest.json, and never on a card. Claire (her outreach or
   research account) and the admins see Suggested at the top of Leads; sellers never get a word of it. One tap:
     Keep   = the Local advertisers add, exactly as Claire's own form (adSeen: onto the card already on the desk, else a new card on Local
              advertisers, looked up like any added company), with each place it was seen, marked auto, by whoever kept it;
     Reject = gone, with an optional reason, and remembered by its name and website so a finder never brings it back.
   A find whose business is already waiting gets the new sighting added to the one waiting. A company taken off the desk (Removed) is not
   suggested again. Business names and websites only, never a person.
   suggest.json: {items: {sid: {sid, name, site, kind, why, src, finder, seen: [{type, link, note, date}], at, state: new|kept|rejected,
   by, done, card, reason, note, desk, lk}}, no: {key: {name, why, note, by, at}}}. Kept and rejected items leave the list after 60 days;
   the rejected names stay.
   4 Dec later (Matthew: "she needs the option to put notes in there as well for when she confirms or declines a lead. And when she confirms
   a lead we need to pull data on that company before it enters our pipeline"):
     Keep   = first the look-up (sglookup): the item stays in Suggested, marked "Looking up", and `php desk.php sglookups` runs in the
              background (started at once, like the added-company look-up's kick; a lost start is picked up by the next sglist). It reads
              only the company's own website (scanSite; with no website, the likely addresses checked the lkVerify way, never Hunter, never
              the state filings, never a people-search): the website, the first phone on it, a general business email (info@, office@ and
              the like; a person's address is left out), the address, the social pages and what they say they do. Its result (lk) waits
              on the item; after SG_LK_WAIT seconds with no result it counts as "found nothing". Claire checks or fills the fields, adds
              her note, and "Add to the pipeline" (sgkeep) makes the card with that data on it: the Local advertisers add, then the blank
              fields filled, one note by "Looked up automatically" saying what was found, and her note as her own card note. The card is
              not queued for the after-adding look-up again (it was just looked up).
     Reject = with an optional reason and an optional note, both kept with the rejection; admins see the recent ones (sglist: rejected). */
if (!defined('DESK')) { http_response_code(404); exit; }

const SG_ACTIONS = ['sglist', 'sglookup', 'sgkeep', 'sgreject', 'sgmine', 'sgundo', 'sgedit'];   /* sgmine, sgundo, sgedit: My recent decisions and Undo (9 Dec .8) */
const SG_MAX_SEEN = 12;
const SG_LK_WAIT = 180;   /* seconds a look-up may run before it counts as "found nothing" (it may still finish and show what it found) */
/* a general business address (info@, office@, events@ ...); anything else on a site may be a person's, and is left out */
const SG_ROLE_MAIL = '/^(info|information|hello|hi|hey|contact|contactus|office|admin|sales|marketing|events?|sponsors?|sponsorships?|community|team|support|service|services|customerservice|customercare|care|help|inquiry|inquiries|enquiry|enquiries|general|mail|frontdesk|front\.desk|reception|booking|bookings|book|reservations?|orders?|store|shop|media|press|pr|donate|donations|giving|partners?|partnerships?|careers|jobs|hr|accounting|billing|appointments?|schedule|scheduling|requests?|quotes?|estimates?|questions|connect|getintouch|social|management|studio|clinic|desk|news|outreach|hola|welcome|staff|feedback|customers?)([._-][a-z0-9._-]+|\d+)?$/';

/* 7 Dec (Matthew: "her and I should be the only people to see the suggested hot leads as they come in"): Matthew and Claire, by name */
function sgMay(string $role, string $me = ''): bool { return function_exists('inIsTeam') ? inIsTeam($me) : strcasecmp(trim($me), 'Matthew Sharpe') === 0; }
/* 9 Dec .8: the Claude Check account looks at Suggested and My recent decisions (it changes nothing) */
function sgSee(string $role, string $me): bool { return sgMay($role, $me) || strcasecmp(trim($me), 'Claude Check') === 0; }
function sgRead(): array { $s = jread('suggest.json', []); return ['items' => is_array($s['items'] ?? null) ? $s['items'] : [], 'no' => is_array($s['no'] ?? null) ? $s['no'] : []]; }
function sgKeys(string $name, string $site): array { $o = []; $n = normName($name); if ($n !== '') $o[] = 'n:' . $n; $h = normSite($site); if ($h !== '') $o[] = 's:' . $h; return $o; }
/* the queue's own lock (a finder's batch and a tap never cross); taken inside the desk's lock when both are needed, never the other way */
function sgLocked(callable $fn) {
    $fh = fopen(DATA_DIR . '/suggest.lock', 'c'); if (!$fh) throw new RuntimeException('No lock file.');
    flock($fh, LOCK_EX); try { return $fn(); } finally { flock($fh, LOCK_UN); fclose($fh); }
}
function sgSave(array $S): void {
    $cut = time() - 60 * 86400;
    foreach ($S['items'] as $k => $it) if (($it['state'] ?? 'new') !== 'new' && (int) ($it['done'] ?? 0) < $cut) unset($S['items'][$k]);
    if (!jwrite('suggest.json', $S)) throw new RuntimeException('Could not save the suggestions.');
}
function sgPending(array $S): int { $n = 0; foreach ($S['items'] as $it) if (($it['state'] ?? '') === 'new') $n++; return $n; }

/* 9 Dec 2026 (Matthew, finder doubles: Claire "feels she has seen a lot of the leads already"): the news reader re-queued companies that
   already have a live card each time it heard a new ad. Now a new sighting of a company with a live card goes straight onto that card's
   `seen` (where we saw them), by SG_BY, and never into Suggested; `php desk.php sgdoubles [--go]` moved the ones already waiting. */
const SG_BY = 'J.A.R.V.I.S.';
const SG_DOUBLE_NOTE = 'already on the desk';
/* one find from a finder: ['ok', 'queued', 'why' (rejected | removed | waiting | kept | on desk), 'sid', 'card' (filed onto a live card)].
   $rows: the card rows to commit (a sighting onto a live card) */
function sgAddOne(array $x, array &$S, array $X, bool $dry, array &$rows = []): array {
    $type = (string) ($x['type'] ?? ''); if (!isset(AD_SRC[$type])) return ['ok' => false, 'error' => 'unknown type'];
    $name = clean($x['name'] ?? '', 100); if (mb_strlen($name) < 2) return ['ok' => false, 'error' => 'no name'];
    $date = (string) ($x['date'] ?? ''); if (!okDay($date) || $date > date('Y-m-d') || $date < date('Y-m-d', strtotime('-400 days'))) return ['ok' => false, 'error' => 'bad day'];
    $link = clean($x['link'] ?? '', 400); if ($link !== '' && !preg_match('#^https?://[^\s<>"]+$#i', $link)) $link = '';
    $note = clean($x['note'] ?? '', 300); if ($link === '' && $note === '') return ['ok' => false, 'error' => 'no link or note'];
    $site = clean($x['site'] ?? '', 160); if ($site !== '' && !preg_match('#^(https?://)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(/\S*)?$#i', $site)) $site = '';
    $seen = ['type' => $type, 'link' => $link, 'note' => $note, 'date' => $date]; $sk = adSeenKey($seen);
    $keys = sgKeys($name, $site);
    $live0 = array_filter($X, fn($R) => !rpOut($R));
    /* onto a live card as a sighting (by J.A.R.V.I.S.), never into Suggested; logged (11 Dec: duplicates removed automatically) */
    $onCard = function (string $cid, string $how) use (&$rows, $X, $seen, $sk, $name, $dry): array {
        foreach ($X[$cid]['seen'] ?? [] as $y) if (adSeenKey($y) === $sk) return ['ok' => true, 'queued' => false, 'why' => 'on desk'];
        foreach ($rows as $y) if (($y['id'] ?? '') === $cid && adSeenKey($y['seen']) === $sk) return ['ok' => true, 'queued' => false, 'why' => 'on desk'];
        $rows[] = ['t' => 'seen', 'id' => $cid, 'seen' => $seen + ['auto' => 1], 'by' => SG_BY, 'at' => time()];
        if (!$dry) sgLog(['at' => time(), 'by' => SG_BY, 'do' => 'autodup', 'name' => $name, 'card' => $cid, 'cardName' => (string) $X[$cid]['name'], 'how' => $how]);
        return ['ok' => true, 'queued' => false, 'why' => 'on desk', 'card' => $cid, 'filed' => true, 'how' => $how];
    };
    $drop = function (string $how, string $why = 'rejected') use ($name, $dry): array {
        if (!$dry) sgLog(['at' => time(), 'by' => SG_BY, 'do' => 'autodrop', 'name' => $name, 'how' => $how]);
        return ['ok' => true, 'queued' => false, 'why' => $why, 'how' => $how];
    };
    /* a rejected one (11 Dec): rejected as a duplicate = a sighting for the card it doubles; any other reason (a chain, not local) = dropped */
    $rejected = function (array $it, string $how) use ($S, $live0, $onCard, $drop): array {
        if (rpIsDupWhy((string) ($it['reason'] ?? ''))) {
            $m = rpMatch($live0, (string) $it['name'], (string) ($it['site'] ?? ''), (string) ($it['dupCard'] ?? $it['desk']['id'] ?? ''));
            if ($m['id'] !== '' && isset($live0[$m['id']])) return $onCard($m['id'], $how . ', rejected before as a duplicate');
        }
        return $drop($how . ': rejected before' . ((string) ($it['reason'] ?? '') !== '' ? ' (' . $it['reason'] . ')' : ''));
    };
    foreach ($keys as $k) if (isset($S['no'][$k])) { $no = $S['no'][$k]; $ri = null;
        foreach ($S['items'] as $it) if (($it['state'] ?? '') === 'rejected' && array_intersect($keys, sgKeys((string) $it['name'], (string) ($it['site'] ?? '')))) $ri = $it;
        return $rejected($ri ?? ['name' => (string) ($no['name'] ?? $name), 'reason' => (string) ($no['why'] ?? '')], 'same name'); }
    /* already on the desk: a removed company never comes back this way; one that already has this very sighting needs nothing */
    $d = dupesOf($X, $name, '', $site, ''); $live = array_values(array_filter($d, fn($y) => !$y['removed']));
    if (!$live && $d) return ['ok' => true, 'queued' => false, 'why' => 'removed'];
    if ($live) { $cid = (string) $live[0]['id']; if (rpOut($X[$cid])) return $drop('same name as a card out of the hot leads', 'removed'); return $onCard($cid, 'same name'); }
    foreach ($S['items'] as $sid => $it) {
        if (!array_intersect($keys, sgKeys((string) $it['name'], (string) ($it['site'] ?? '')))) continue;
        $has = false; foreach ($it['seen'] as $y) if (adSeenKey($y) === $sk) $has = true;
        if (($it['state'] ?? '') === 'new') {
            if (!$has && count($it['seen']) < SG_MAX_SEEN) { $S['items'][$sid]['seen'][] = $seen; if (($it['site'] ?? '') === '' && $site !== '') $S['items'][$sid]['site'] = $site; }
            return ['ok' => true, 'queued' => false, 'why' => 'waiting', 'sid' => (string) $sid];
        }
        if ($has) return ['ok' => true, 'queued' => false, 'why' => 'kept'];
    }
    /* 11 Dec (Matthew: "we are already scanning for dupes before we give it to her"): the spelling match (rpMatch), first against the cards,
       then against the finds already decided or waiting; a confident one never reaches Suggested */
    $m = rpMatch($live0, $name, $site, '', true);
    if ($m['id'] !== '' && in_array($m['how'], ['exact', 'spelling'], true)) return $onCard($m['id'], 'spelling: ' . (string) $X[$m['id']]['name']);
    $fs = sgFuzzyItem($S, $name);
    if ($fs !== '') { $it = $S['items'][$fs]; $st = (string) ($it['state'] ?? '');
        if ($st === 'new') { $has = false; foreach ($it['seen'] as $y) if (adSeenKey($y) === $sk) $has = true;
            if (!$has && count($it['seen']) < SG_MAX_SEEN) $S['items'][$fs]['seen'][] = $seen;
            if (!$dry) sgLog(['at' => time(), 'by' => SG_BY, 'do' => 'autodup', 'name' => $name, 'sid' => $fs, 'into' => (string) $it['name'], 'how' => 'spelling, waiting in Suggested']);
            return ['ok' => true, 'queued' => false, 'why' => 'waiting', 'sid' => $fs, 'how' => 'spelling']; }
        if ($st === 'kept' && ($c = (string) ($it['card'] ?? '')) !== '' && isset($live0[$c])) return $onCard($c, 'spelling: kept before as ' . (string) $it['name']);
        if ($st === 'rejected') return $rejected($it, 'spelling: ' . (string) $it['name']);
    }
    $sid = substr(sha1('sg|' . $name . '|' . $sk . '|' . microtime()), 0, 10);
    if (!$dry) $S['items'][$sid] = ['sid' => $sid, 'name' => $name, 'site' => $site, 'kind' => clean($x['kind'] ?? '', 60), 'why' => clean($x['why'] ?? '', 160),
        'src' => clean($x['src'] ?? '', 240), 'finder' => clean($x['finder'] ?? '', 20), 'seen' => [$seen], 'at' => time(), 'state' => 'new',
        'desk' => null];
    return ['ok' => true, 'queued' => true, 'sid' => $sid];
}
/* the one find (waiting, kept or rejected) a name confidently matches by spelling (rpScore); '' when none or two different ones fit */
function sgFuzzyItem(array $S, string $name, string $skip = ''): string {
    $sc = []; foreach ($S['items'] as $sid => $it) { if ((string) $sid === $skip) continue; $v = rpScore($name, (string) ($it['name'] ?? ''), true); if ($v !== null) $sc[] = [(string) $sid, $v, implode('', rpCore((string) $it['name']))]; }
    if (!$sc) return ''; usort($sc, fn($p, $q) => $p[1] <=> $q[1]); $b = $sc[0];
    foreach ($sc as $x) if ($x[2] !== $b[2] && $x[1] <= $b[1] + 1 && $b[1] > 0) return '';
    /* among several finds of the same company, a waiting one first, then kept, then rejected */
    $same = array_filter($sc, fn($x) => $x[2] === $b[2] && $x[1] <= $b[1] + 0.5); $pick = $b[0]; $rk = ['new' => 0, 'kept' => 1, 'rejected' => 2];
    foreach ($same as $x) if (($rk[$S['items'][$x[0]]['state'] ?? 'rejected'] ?? 3) < ($rk[$S['items'][$pick]['state'] ?? 'rejected'] ?? 3)) $pick = $x[0];
    return $pick;
}
/* how many finds were taken out automatically today (suggest.log autodup + autodrop), for the quiet line on Suggested */
function sgAutoToday(): int {
    $fh = @fopen(DATA_DIR . '/suggest.log', 'rb'); if (!$fh) return 0; $t0 = strtotime('today'); $n = 0;
    while (($l = fgets($fh)) !== false) { if (strpos($l, '"autod') === false) continue; $r = json_decode($l, true); if (is_array($r) && in_array($r['do'] ?? '', ['autodup', 'autodrop'], true) && (int) ($r['at'] ?? 0) >= $t0) $n++; }
    fclose($fh); return $n;
}
/* the waiting queue cleaned the same way (11 Dec one-off and php desk.php sgdedupe [--go]): each waiting find that is a duplicate of a card,
   of a decided find, or of an older waiting one, is closed (its sightings onto the card, or into the older waiting one); logged */
function sgDedupeQueue(bool $go): array {
    return withLock(function () use ($go) {
        sync('sponsor', true); $X = recsAll('sponsor');
        return sgLocked(function () use ($go, $X) {
            $S = sgRead(); $out = []; $rows = []; $now = time();
            $wait = array_filter($S['items'], fn($it) => ($it['state'] ?? '') === 'new'); uasort($wait, fn($p, $q) => (int) $p['at'] <=> (int) $q['at']);
            foreach ($wait as $sid => $it) {
                $sid = (string) $sid; $T = $S; unset($T['items'][$sid]); $r = []; $res = null;
                foreach ((array) $it['seen'] as $y) { $res = sgAddOne(['name' => $it['name'], 'site' => $it['site'] ?? '', 'type' => $y['type'] ?? '', 'link' => $y['link'] ?? '', 'note' => $y['note'] ?? '', 'date' => $y['date'] ?? '', 'kind' => $it['kind'] ?? ''], $T, $X, !$go, $r);
                    if (!empty($res['queued'])) break; }
                if (!$res || !empty($res['queued']) || empty($res['ok'])) continue;   /* not a duplicate: stays waiting */
                $out[] = ['sid' => $sid, 'name' => (string) $it['name'], 'why' => (string) $res['why'], 'how' => (string) ($res['how'] ?? ''), 'card' => (string) ($res['card'] ?? ''), 'into' => (string) ($res['sid'] ?? '')];
                if ($go) { $S = $T; $rows = array_merge($rows, $r);
                    $S['items'][$sid] = ['state' => $res['why'] === 'rejected' || $res['why'] === 'removed' ? 'rejected' : 'kept', 'by' => SG_BY, 'done' => $now, 'card' => (string) ($res['card'] ?? ''), 'note' => 'duplicate, removed automatically', 'reason' => $res['why'] === 'rejected' ? 'duplicate (removed automatically)' : '', 'double' => 1] + $it; }
            }
            if ($go && $out) { sgSave($S); if ($rows) { commit('sponsor', $rows); rpRefresh(array_column($rows, 'id')); } }
            return ['ok' => true, 'go' => $go, 'removed' => $out, 'waiting' => sgPending($go ? $S : sgRead())];
        });
    });
}
/* php desk.php adseen-auto: a finder's whole batch */
function sgAddMany(array $rows, bool $dry): array {
    return withLock(function () use ($rows, $dry) {
        sync('sponsor', true); $X = recs('sponsor');
        return sgLocked(function () use ($rows, $dry, $X) {
            $S = sgRead(); $out = []; $cr = [];
            foreach (array_slice($rows, 0, 500) as $i => $x) $out[] = ['i' => $i] + (is_array($x) ? sgAddOne($x, $S, $X, $dry, $cr) : ['ok' => false, 'error' => 'not an object']);
            $rp = null; if (!$dry) { sgSave($S); if ($cr) { commit('sponsor', $cr); $rp = rpRefresh(array_column($cr, 'id')); } }   /* 11 Dec: the repeat count, note and rank */
            return ['ok' => true, 'dry' => $dry, 'waiting' => sgPending($S), 'onCards' => count($cr), 'rows' => $out] + ($rp ? ['repeat' => $rp] : []);
        });
    });
}

/* php desk.php sgdoubles [--go] (9 Dec 2026, one-off): every waiting suggestion whose company has a live card (the one it was linked to,
   or one found now by name, website or phone) has its sightings put on that card and is closed as kept by SG_BY with the note
   SG_DOUBLE_NOTE (kept in suggest.json like any kept one). Without --go: what it would do. */
function sgDoubles(bool $go): array {
    return withLock(function () use ($go) {
        sync('sponsor', true); $X = recs('sponsor');
        return sgLocked(function () use ($go, $X) {
            $S = sgRead(); $now = time(); $rows = []; $out = [];
            foreach ($S['items'] as $sid => $it) {
                if (($it['state'] ?? '') !== 'new') continue;
                $cid = (string) ($it['desk']['id'] ?? ''); if ($cid === '' || !isset($X[$cid]) || !empty($X[$cid]['off'])) {
                    $d = array_values(array_filter(dupesOf($X, (string) $it['name'], '', (string) ($it['site'] ?? ''), ''), fn($y) => !$y['removed'])); $cid = $d ? (string) $d[0]['id'] : ''; }
                if ($cid === '') continue;
                $have = array_map('adSeenKey', (array) ($X[$cid]['seen'] ?? [])); $n = 0;
                foreach ((array) ($it['seen'] ?? []) as $y) { $k = adSeenKey($y); if (in_array($k, $have, true)) continue; $have[] = $k;
                    $rows[] = ['t' => 'seen', 'id' => $cid, 'seen' => ['type' => (string) ($y['type'] ?? ''), 'link' => (string) ($y['link'] ?? ''), 'note' => (string) ($y['note'] ?? ''), 'date' => (string) ($y['date'] ?? ''), 'auto' => 1], 'by' => SG_BY, 'at' => $now]; $n++; }
                $out[] = ['sid' => (string) $sid, 'name' => (string) $it['name'], 'card' => $cid, 'cardName' => (string) $X[$cid]['name'], 'sightings' => $n];
                if ($go) { $S['items'][$sid] = ['state' => 'kept', 'by' => SG_BY, 'done' => $now, 'card' => $cid, 'note' => SG_DOUBLE_NOTE, 'double' => 1] + $it; unset($S['items'][$sid]['lk']['scan']); }
            }
            if ($go && $out) { if ($rows) { commit('sponsor', $rows); rpRefresh(array_column($rows, 'id')); } sgSave($S); }
            return ['ok' => true, 'go' => $go, 'closed' => count($out), 'sightings' => count($rows), 'items' => $out, 'waiting' => sgPending($S)];
        });
    });
}

/* ---- the look-up before the pipeline (4 Dec later; see the top of this file) ---- */
function sgGeneralMail(string $e): bool { $l = strtolower((string) strstr($e, '@', true)); return $l !== '' && (bool) preg_match(SG_ROLE_MAIL, $l); }
/* the look-up as the page shows it: running, done or failed (a run past SG_LK_WAIT seconds counts as failed: found nothing) */
function sgLkView(?array $lk, int $now): ?array {
    if (!$lk) return null; $v = $lk; unset($v['scan']);
    if (($v['state'] ?? '') === 'running' && (int) ($v['at'] ?? 0) < $now - SG_LK_WAIT) { $v['state'] = 'failed'; $v['err'] = 'the look-up took too long'; $v['late'] = 1; }
    return $v;
}
/* start `php desk.php sglookups` in the background unless one is running (the tests run it themselves: DESK_LOOKUP_NOKICK) */
function sgKick(): bool {
    if (getenv('DESK_LOOKUP_NOKICK')) return false;
    $lk = @fopen(DATA_DIR . '/sg-lookup-run.lock', 'c'); if (!$lk) return false;
    if (!flock($lk, LOCK_EX | LOCK_NB)) { fclose($lk); return false; }
    flock($lk, LOCK_UN); fclose($lk);
    $desk = __DIR__ . '/desk.php'; if (!is_file($desk) || !function_exists('exec')) return false;
    @exec('DESK_DATA=' . escapeshellarg((string) DATA_DIR) . ' ' . escapeshellarg(deskPhp()) . ' ' . escapeshellarg($desk) . ' sglookups --quiet >> ' . escapeshellarg(DATA_DIR . '/sg-lookup.log') . ' 2>&1 &');
    return true;
}
/* one suggestion's look-up: its own website only. Returns the lk record (state done or failed), with the website read kept in 'scan'. */
function sgLookupOne(array $it): array {
    $t0 = time(); $L = ['id' => 'sg-' . $it['sid'], 'name' => (string) $it['name'], 'site' => (string) ($it['site'] ?? ''), 'phone' => '', 'contacts' => [], 'added' => []];
    if ($L['site'] === '' && !empty($it['desk']['id']) && ($R = recs('sponsor')[$it['desk']['id']] ?? null)) $L = ['site' => (string) ($R['site'] ?? ''), 'phone' => (string) ($R['phone'] ?? ''), 'contacts' => $R['contacts'] ?? [], 'added' => $R['added'] ?? []] + $L;
    $how = ''; $tried = 0;
    if (siteOf($L) === '') {
        /* no website: the likely addresses, each kept only when the page shows the name AND a phone we know or a Springs-area address
           (lkVerify); at most 6 that answer, about 90 seconds. Never Hunter. */
        foreach (lkCandidates($L) as $d) {
            if ($tried >= 6 || time() - $t0 > 90) break;
            if (!lkResolves($d)) continue; $tried++;
            $v = lkVerify('https://' . $d . '/', $L, null); if (!$v['ok'] && lkResolves('www.' . $d)) $v = lkVerify('https://www.' . $d . '/', $L, null);
            if ($v['ok']) { $L['site'] = $v['site']; $how = $v['how']; break; }
        }
    }
    $site = siteOf($L); $f = ['site' => $site, 'siteHow' => $how, 'phone' => '', 'phoneWhere' => '', 'email' => '', 'emailWhere' => '', 'addr' => '', 'social' => [], 'about' => '', 'kind' => '', 'contact' => '', 'miles' => null];
    if ($site === '') return ['state' => 'failed', 'err' => $tried ? 'no website found (' . $tried . ' likely address' . ($tried === 1 ? '' : 'es') . ' checked; none showed the name with a Springs-area address)' : 'no website to read', 'f' => $f, 'tried' => $tried, 'end' => time()];
    $scan = scanSite($L, null);
    if (empty($scan['ok'])) return ['state' => 'failed', 'err' => 'their website could not be read (' . ($scan['err'] ?: 'no answer') . ')', 'f' => $f, 'end' => time()];
    foreach ($scan['emails'] as $e) if (sgGeneralMail($e['email'])) { $f['email'] = $e['email']; $f['emailWhere'] = $e['where']; break; }
    if ($scan['phones']) { $f['phone'] = $scan['phones'][0]['phone']; $f['phoneWhere'] = $scan['phones'][0]['where']; }
    $f['addr'] = (string) $scan['addr']; $f['social'] = array_values((array) $scan['social']); $f['about'] = (string) ($scan['desc'] ?? '');
    $f['kind'] = lkKind((array) ($scan['types'] ?? [])); $f['contact'] = (string) ($scan['pages']['contact'] ?? ''); if (isset($scan['miles'])) $f['miles'] = $scan['miles'];
    $any = $f['phone'] !== '' || $f['email'] !== '' || $f['addr'] !== '' || $f['social'];
    /* the website read without the email addresses that may be a person's (scans.json keeps what the card shows) */
    $scan['emails'] = array_values(array_filter($scan['emails'], fn($e) => sgGeneralMail($e['email'])));
    return ['state' => 'done', 'err' => '', 'f' => $f, 'any' => $any, 'scan' => $scan, 'end' => time()];
}
/* php desk.php sglookups: every look-up waiting, oldest first, about four minutes at most; one run at a time */
function sgRun(bool $log = false): array {
    $lk = fopen(DATA_DIR . '/sg-lookup-run.lock', 'c'); if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) return ['busy' => 1];
    $out = []; $t0 = time(); $done = [];
    try {
        while (time() - $t0 < 240) {
            $S = sgRead(); $next = null;
            foreach ($S['items'] as $sid => $it) if (($it['state'] ?? '') === 'new' && ($it['lk']['state'] ?? '') === 'running' && !isset($done[$sid . '|' . $it['lk']['at']]) && (!$next || $it['lk']['at'] < $next['lk']['at'])) $next = $it;
            if (!$next) break;
            $sid = (string) $next['sid']; $at = (int) $next['lk']['at']; $done[$sid . '|' . $at] = 1;
            try { $r = sgLookupOne($next); } catch (Throwable $e) { $r = ['state' => 'failed', 'err' => 'the look-up stopped (' . mb_substr($e->getMessage(), 0, 120) . ')', 'f' => null, 'end' => time()]; error_log('peak desk suggest look-up: ' . $e->getMessage()); }
            sgLocked(function () use ($sid, $at, $r) {
                $S = sgRead(); $it = $S['items'][$sid] ?? null;
                if (!$it || ($it['state'] ?? '') !== 'new' || (int) ($it['lk']['at'] ?? 0) !== $at) return;   /* kept, rejected or started again meanwhile */
                $S['items'][$sid]['lk'] = ['at' => $at, 'by' => (string) ($it['lk']['by'] ?? '')] + $r; sgSave($S);
            });
            $out[$sid] = ['name' => $next['name'], 'state' => $r['state'], 'err' => $r['err'] ?? ''];
            if ($log) echo date('c') . " sg $sid " . $next['name'] . ': ' . $r['state'] . (($r['err'] ?? '') !== '' ? ' (' . $r['err'] . ')' : '') . "\n";
        }
    } finally { flock($lk, LOCK_UN); fclose($lk); }
    return $out;
}
/* what the look-up note on the card says */
function sgLkNote(?array $lk, string $by): string {
    $f = $lk['f'] ?? null; $ok = ($lk['state'] ?? '') === 'done';
    if (!$ok) return 'Looked up before it was added (kept from Suggested by ' . $by . '): the look-up found nothing' . (!empty($lk['err']) ? ' (' . $lk['err'] . ')' : '') . '.';
    $N = [];
    if ($f['site'] !== '') $N[] = 'Website: ' . $f['site'] . ($f['siteHow'] !== '' ? ' (found: ' . $f['siteHow'] . ')' : '') . '.';
    $N[] = $f['phone'] !== '' ? 'Phone on their site: ' . $f['phone'] . ' (' . $f['phoneWhere'] . ').' : 'No phone on their site.';
    $N[] = $f['email'] !== '' ? 'General email on their site: ' . $f['email'] . ' (' . $f['emailWhere'] . ').' : 'No general email on their site.';
    if ($f['addr'] !== '') $N[] = 'Address on their site: ' . $f['addr'] . '.';
    if ($f['social']) $N[] = 'Social pages: ' . implode(', ', $f['social']) . '.';
    if ($f['contact'] !== '') $N[] = 'Contact page: ' . $f['contact'] . '.';
    if ($f['miles'] !== null) $N[] = $f['miles'] . ' mi from Peak.';
    return mb_substr('Looked up before it was added (kept from Suggested by ' . $by . '): ' . implode(' ', $N), 0, 1000);
}

/* ---- Undo and My recent decisions (2026-12-09 .8, Matthew for Claire: "make it easy for her to fix mistakes after Keep or Reject") ----
   Undo on the toast for about 10 seconds after every Keep or Reject (sgundo from: toast, logged "undo"), and My recent decisions under
   Suggested (sgmine): the decisions of the last SG_UNDO_DAYS days, her own (an admin sees everyone's, with who; Claude Check looks). From it:
     Bring back  a rejected one to Suggested (sgundo from: list, logged "reopen"): the remembered name and website are forgotten, so it can be
                 kept or rejected again; "Bring back and keep" is the same, then the Keep sheet (the look-up, then Add to the pipeline).
     Undo Keep   the card Keep made comes off the desk the desk's own way (the leaddel row: Removed, never deleted, history kept), with a note
                 saying who undid it, and the company is back in Suggested. Only when nobody has worked the card since (sgWork): no touch,
                 note, stage, owner, follow-up, tour, desk email, contact change, rename, Don't contact, proposal or Inbox email beyond what
                 Keep itself wrote (Keep's rows, the look-up's, sightings from the finders), and the card was made by that Keep, not already
                 on the desk. Otherwise refused, with what happened and who did it; the note and the box still change.
     Edit       the note (on a kept one, her Keep note on the card is replaced too), the reject reason, and "Website needs work" (in or out
                 of Websites, desk-websites.php), logged "edit".
   A decision is changed by whoever made it or an admin, within SG_UNDO_DAYS days. Keeping one again whose card an Undo took off puts that
   same card back (leadback), so its history stays one card. Rows this writes on a card carry sg: <sid>, so they never count as work. */
const SG_UNDO_DAYS = 7;
const SG_KEEP_SECS = 10;   /* Keep's own rows on the card land within this many seconds of its time */
function sgMayChange(array $it, string $me, string $role): ?string {
    if (strcasecmp(trim($me), 'Claude Check') === 0) return 'This account only looks.';
    if (strcasecmp((string) ($it['by'] ?? ''), $me) !== 0 && $role !== 'admin') return 'Only ' . ($it['by'] ?? 'the person who decided') . ' or Matthew can change that one.';
    if ((int) ($it['done'] ?? 0) < time() - SG_UNDO_DAYS * 86400) return 'That was decided more than ' . SG_UNDO_DAYS . ' days ago, so it can no longer be changed here. Ask Matthew.';
    return null;
}
/* what worked a kept card since its Keep: [sid => ['ok' => may come off, 'made' => Keep made it, 'why' => plain words]]; one read of the
   desk's log and the Inbox's for every kept one asked about */
function sgWork(array $items): array {
    $want = []; $out = [];
    foreach ($items as $it) { $sid = (string) $it['sid']; $c = (string) ($it['card'] ?? '');
        if (($it['state'] ?? '') !== 'kept') continue;
        if ($c === '') { $out[$sid] = ['ok' => false, 'made' => false, 'why' => 'No card was made for it.']; continue; }
        $want[$c][] = $sid; }
    if (!$want) return $out;
    $X = recsAll('sponsor'); $I = []; foreach ($items as $it) $I[(string) $it['sid']] = $it;
    $hit = []; $madeLog = [];
    $words = ['touch' => 'a call, email or visit was logged', 'note' => 'a note was added', 'notedel' => 'a note was taken off', 'status' => 'its stage was changed', 'owner' => 'someone took it',
        'next' => 'a follow-up was set', 'tour' => 'a tour was booked', 'tourdel' => 'a tour was changed', 'tourmove' => 'a tour was changed', 'tourout' => 'a tour was marked', 'dmail' => 'an email went from the desk', 'contact' => 'a contact was added',
        'contactedit' => 'a contact was changed', 'contactdel' => 'a contact was taken off', 'rename' => 'it was renamed', 'dnc' => 'Don’t contact was marked', 'site' => 'its website was changed', 'proposal' => 'a proposal was made',
        'signed' => 'it was signed', 'sponsor' => 'it was signed', 'todo' => 'a to-do was added', 'leaddel' => 'it was taken off the desk', 'leadback' => 'it was brought back', 'phonefix' => 'a phone was fixed', 'fill' => 'its details were filled in'];
    $scan = function (string $file, bool $inbox) use (&$want, &$hit, &$madeLog, $I, $words) {
        $fh = @fopen(DATA_DIR . '/' . $file, 'rb'); if (!$fh) return;
        while (($line = fgets($fh)) !== false) {
            $c = ''; foreach ($want as $cid => $_) if (strpos($line, '"' . $cid . '"') !== false) { $c = (string) $cid; break; }
            if ($c === '') continue;
            $r = json_decode($line, true); if (!is_array($r)) continue;
            if ((string) ($r['id'] ?? $r['lead'] ?? '') !== $c) continue;
            if ($inbox && ($r['w'] ?? 'sponsor') !== 'sponsor') continue;
            $at = (int) ($r['at'] ?? 0); $by = (string) ($r['by'] ?? ''); $t = (string) ($r['t'] ?? '');
            foreach ($want[$c] as $sid) {
                $it = $I[$sid]; $done = (int) ($it['done'] ?? 0); $keeper = (string) ($it['by'] ?? '');
                if (!$inbox && $t === 'lead' && $at >= $done - 1 && $at <= $done + SG_KEEP_SECS) $madeLog[$sid] = true;
                if (isset($hit[$sid]) || $at < $done) continue;
                if (!$inbox) {
                    if (!empty($r['sg']) || !empty($r['rpt']) || $by === AUTO_BY || $t === 'seen') continue;   /* ours, the look-up's, a sighting, the repeat-advertiser note (11 Dec) */
                    if ($at <= $done + SG_KEEP_SECS && strcasecmp($by, $keeper) === 0) continue;      /* what Keep itself wrote (its rows may land a few seconds after its time) */
                    if ($t === 'note' && (string) ($it['cardNote'] ?? '') !== '' && noteKey($r) === $it['cardNote']) continue;
                }
                $hit[$sid] = ['what' => $inbox ? 'an email came in on it' : ($words[$t] ?? 'someone worked it'), 'by' => $inbox ? '' : $by, 'at' => $at];
            }
        }
        fclose($fh);
    };
    $scan(W('sponsor')['log'], false); $scan('inbox.log', true);
    if (function_exists('dlAll')) foreach (dlAll() as $D) { $c = (string) ($D['id'] ?? ''); if (!isset($want[$c]) || !empty($D['off'])) continue;
        foreach ($want[$c] as $sid) if (!isset($hit[$sid])) $hit[$sid] = ['what' => 'a proposal was made', 'by' => (string) ($D['by'] ?? ''), 'at' => (int) ($D['at'] ?? 0)]; }
    foreach ($want as $c => $sids) foreach ($sids as $sid) {
        $it = $I[$sid]; $R = $X[$c] ?? null; $made = array_key_exists('made', $it) ? !empty($it['made']) : !empty($madeLog[$sid]);
        if (!$R) { $out[$sid] = ['ok' => false, 'made' => $made, 'why' => 'Its card is not on the desk.']; continue; }
        if (!empty($R['off'])) { $out[$sid] = ['ok' => false, 'made' => $made, 'why' => 'Its card was already taken off the desk' . (!empty($R['off']['by']) ? ' by ' . $R['off']['by'] : '') . '.']; continue; }
        if (!$made) { $out[$sid] = ['ok' => false, 'made' => false, 'why' => (string) $R['name'] . ' was already on the desk before it was kept, so Undo can’t take the card off.']; continue; }
        if (isset($hit[$sid])) { $h = $hit[$sid]; $out[$sid] = ['ok' => false, 'made' => true, 'why' => 'Someone has worked the card since: ' . $h['what'] . ($h['by'] !== '' ? ' by ' . $h['by'] : '') . ($h['at'] ? ' on ' . date('M j', $h['at']) : '') . '. The card stays on the desk.']; continue; }
        $out[$sid] = ['ok' => true, 'made' => true, 'why' => ''];
    }
    return $out;
}
/* one decision as My recent decisions shows it */
function sgDecView(array $it, ?array $work, array $W, string $me, string $role): array {
    $X = recsAll('sponsor'); $c = (string) ($it['card'] ?? ''); $R = $c !== '' ? ($X[$c] ?? null) : null; $web = false;
    foreach ($W as $e) { if ((string) ($e['sid'] ?? '') === (string) $it['sid'] || ($c !== '' && (string) ($e['card'] ?? '') === $c) || ($c === '' && normName((string) ($e['name'] ?? '')) === normName((string) $it['name']))) { $web = true; break; } }
    $may = sgMayChange($it, $me, $role);
    return ['sid' => (string) $it['sid'], 'name' => (string) $it['name'], 'site' => (string) ($it['site'] ?? ''), 'kind' => (string) ($it['kind'] ?? ''), 'state' => (string) $it['state'], 'by' => (string) ($it['by'] ?? ''),
        'done' => (int) ($it['done'] ?? 0), 'note' => (string) ($it['note'] ?? ''), 'reason' => (string) ($it['reason'] ?? ''), 'web' => $web, 'seen' => $it['seen'] ?? [],
        'card' => $R ? ['id' => $c, 'name' => (string) $R['name'], 'off' => !empty($R['off'])] : null, 'may' => $may === null, 'mayWhy' => (string) $may,
        'undo' => $it['state'] === 'rejected' ? ['ok' => $may === null, 'why' => (string) $may] : ['ok' => $may === null && !empty($work['ok']), 'why' => $may ?? (string) ($work['why'] ?? '')]];
}
function sgLog(array $r): void { @file_put_contents(DATA_DIR . '/suggest.log', jline($r), FILE_APPEND | LOCK_EX); }
/* the item as sglist gives it */
function sgItemView(array $it): array { $it['last'] = $it['seen'] ? max(array_map(fn($y) => (string) $y['date'], $it['seen'])) : ''; $it['lk'] = sgLkView($it['lk'] ?? null, time()); return $it; }
const SG_DECIDED = ['by', 'done', 'card', 'note', 'reason', 'web', 'made', 'cardNote', 'double'];

function sgAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (!sgSee($ROLE, $ME) || (!sgMay($ROLE, $ME) && !in_array($action, ['sglist', 'sgmine'], true))) fail('Suggested is for Claire and Matthew.', 403);
    /* My recent decisions (9 Dec .8): the last SG_UNDO_DAYS days; your own, or everyone's for an admin and the Claude Check account */
    if ($action === 'sgmine') {
        $S = sgRead(); $all = $ROLE === 'admin' || strcasecmp(trim($ME), 'Claude Check') === 0; $cut = time() - SG_UNDO_DAYS * 86400; $L = [];
        foreach ($S['items'] as $it) if (in_array($it['state'] ?? '', ['kept', 'rejected'], true) && (int) ($it['done'] ?? 0) >= $cut && ($all || strcasecmp((string) ($it['by'] ?? ''), $ME) === 0)) $L[] = $it;
        usort($L, fn($a, $b) => (int) $b['done'] <=> (int) $a['done']); $L = array_slice($L, 0, 200);
        $work = sgWork($L); $W = function_exists('webRead') && function_exists('webMay') && webMay($ME) ? webRead()['items'] : [];
        return ['ok' => true, 'all' => $all, 'days' => SG_UNDO_DAYS, 'items' => array_map(fn($it) => sgDecView($it, $work[(string) $it['sid']] ?? null, $W, $ME, $ROLE), $L)];
    }
    if ($action === 'sglist') {
        $S = sgRead(); $X = recs('sponsor'); $o = [];
        foreach ($S['items'] as $it) {
            if (($it['state'] ?? '') !== 'new') continue;
            if (!empty($it['desk']['id']) && (empty($X[$it['desk']['id']]) || !empty($X[$it['desk']['id']]['off']))) $it['desk'] = null;
            $it['last'] = max(array_map(fn($y) => (string) $y['date'], $it['seen'])); $it['lk'] = sgLkView($it['lk'] ?? null, time()); $o[] = $it;
            if (($it['lk']['state'] ?? '') === 'running' && (int) $it['lk']['at'] < time() - 20) $stuck = true;
        }
        if (!empty($stuck)) sgKick();   /* a look-up waiting with no run going (a lost start): start one */
        /* a business seen in more places first, then the newest */
        usort($o, fn($a, $b) => [count($b['seen']), $b['last'], $b['at']] <=> [count($a['seen']), $a['last'], $a['at']]);
        $k = 0; $r = 0; foreach ($S['items'] as $it) { if (($it['state'] ?? '') === 'kept') $k++; elseif (($it['state'] ?? '') === 'rejected') $r++; }
        $out = ['ok' => true, 'items' => array_slice($o, 0, 400), 'n' => count($o), 'kept' => $k, 'rejected' => $r, 'types' => AD_SRC, 'autoToday' => sgAutoToday()];   /* 11 Dec: duplicates removed automatically today */
        /* the admins: the recent rejections, with the reason and the note (4 Dec later) */
        if ($ROLE === 'admin') {
            $rj = array_values(array_filter($S['items'], fn($it) => ($it['state'] ?? '') === 'rejected')); usort($rj, fn($a, $b) => (int) $b['done'] <=> (int) $a['done']);
            $out['rejectedList'] = array_map(fn($it) => ['sid' => $it['sid'], 'name' => $it['name'], 'by' => (string) ($it['by'] ?? ''), 'done' => (int) $it['done'], 'reason' => (string) ($it['reason'] ?? ''), 'note' => (string) ($it['note'] ?? '')], array_slice($rj, 0, 50));
        }
        return $out;
    }
    if (!$isPost) fail('POST required', 405);
    if ($ME === 'Claude Check') fail('This account only looks.', 403);
    $sid = (string) ($body['sid'] ?? ''); if (!preg_match('/^[a-f0-9]{10}$/', $sid)) fail('No such suggestion.', 404);
    /* Undo (the toast, logged "undo") and Bring back / Undo Keep (My recent decisions, logged "reopen"): the decision is taken back and the
       company waits in Suggested again (9 Dec .8, see above) */
    if ($action === 'sgundo') {
        $do = ($body['from'] ?? '') === 'toast' ? 'undo' : 'reopen';
        return withLock(function () use ($sid, $ME, $ROLE, $do) {
            return sgLocked(function () use ($sid, $ME, $ROLE, $do) {
                $S = sgRead(); $it = $S['items'][$sid] ?? null; if (!$it) fail('No such suggestion.', 404);
                if (($it['state'] ?? '') === 'new') fail('It is already back in Suggested.', 409);
                if (($m = sgMayChange($it, $ME, $ROLE)) !== null) fail($m, 403);
                $now = time(); $was = (string) $it['state']; $card = (string) ($it['card'] ?? ''); $removed = false;
                if ($was === 'kept') {
                    $wk = sgWork([$it])[$sid] ?? ['ok' => false, 'why' => 'It could not be checked.'];
                    if (empty($wk['ok'])) fail($wk['why'] . ' You can still change your note and the Website box.', 409);
                    $T = W('sponsor')['T'];
                    commit('sponsor', [['t' => $T['note'], 'id' => $card, 'note' => 'Taken off the desk: ' . $ME . ' undid Keep from Suggested, so ' . $it['name'] . ' is back in Suggested.', 'by' => $ME, 'at' => $now, 'sg' => $sid],
                        ['t' => $T['del'], 'id' => $card, 'by' => $ME, 'at' => $now, 'sg' => $sid]]);
                    $removed = true;
                } else {
                    foreach (sgKeys((string) $it['name'], (string) ($it['site'] ?? '')) as $k) if (isset($S['no'][$k]) && (int) ($S['no'][$k]['at'] ?? 0) === (int) $it['done']) unset($S['no'][$k]);
                }
                $past = ['state' => $was] + array_intersect_key($it, array_flip(SG_DECIDED)) + ['undone' => $now, 'undoneBy' => $ME];
                $n = array_diff_key($it, array_flip(SG_DECIDED)); $n['state'] = 'new'; $n['past'] = array_slice(array_merge((array) ($it['past'] ?? []), [$past]), -10);
                if ($removed) $n['undo'] = ['card' => $card, 'at' => $now, 'by' => $ME]; else unset($n['undo']);
                if ($was === 'rejected' && !empty($it['undo']['card'])) $n['undo'] = $it['undo'];
                $S['items'][$sid] = $n; sgSave($S);
                /* out of Websites too: the record this decision made (or the card's, now off the desk) */
                $webOut = false;
                if (function_exists('webFind') && ($e = webFind($sid, $removed ? $card : '', '')) !== null) $webOut = webDropKey((string) $e['k'], $ME);
                sgLog(['at' => $now, 'by' => $ME, 'do' => $do, 'sid' => $sid, 'name' => $it['name'], 'was' => $was, 'card' => $card, 'removed' => $removed, 'web' => $webOut]);
                return ['ok' => true, 'sid' => $sid, 'was' => $was, 'removed' => $removed, 'web' => $webOut, 'name' => (string) $it['name'], 'item' => sgItemView($n), 'waiting' => sgPending($S)];
            });
        });
    }
    /* fix a decision (9 Dec .8, logged "edit"): the note, the reject reason, "Website needs work"; a kept one's card stays as it is, but
       her Keep note on it is replaced (the old one taken off the card's notes; the log keeps it) */
    if ($action === 'sgedit') {
        return withLock(function () use ($sid, $ME, $ROLE, $body) {
            return sgLocked(function () use ($sid, $ME, $ROLE, $body) {
                $S = sgRead(); $it = $S['items'][$sid] ?? null; if (!$it) fail('No such suggestion.', 404);
                if (!in_array($it['state'] ?? '', ['kept', 'rejected'], true)) fail('It is waiting in Suggested: decide it there.', 409);
                if (($m = sgMayChange($it, $ME, $ROLE)) !== null) fail($m, 403);
                $now = time(); $chg = []; $kept = $it['state'] === 'kept'; $card = (string) ($it['card'] ?? '');
                $X = $card !== '' ? recsAll('sponsor') : []; $R = $X[$card] ?? null; $live = $R && empty($R['off']);
                if (array_key_exists('note', $body)) {
                    $nt = clean($body['note'] ?? '', 1000); $old = (string) ($it['note'] ?? '');
                    if ($nt !== $old) {
                        $chg['note'] = [$old, $nt]; $S['items'][$sid]['note'] = $nt;
                        if ($kept && $live) {
                            $rows = []; $T = W('sponsor')['T'];
                            foreach ($R['notes'] as $x) if (((string) ($it['cardNote'] ?? '') !== '' && $x['k'] === $it['cardNote']) || ($old !== '' && strcasecmp((string) $x['by'], (string) $it['by']) === 0 && (string) $x['note'] === $old && (int) $x['at'] >= (int) $it['done'] && (int) $x['at'] <= (int) $it['done'] + SG_KEEP_SECS)) { $rows[] = ['t' => $T['notedel'], 'id' => $card, 'nk' => $x['k'], 'by' => $ME, 'at' => $now, 'sg' => $sid]; break; }
                            if ($nt !== '') { $nr = ['t' => $T['note'], 'id' => $card, 'note' => $nt, 'by' => (string) $it['by'], 'at' => $now, 'sg' => $sid] + (strcasecmp((string) $it['by'], $ME) !== 0 ? ['fixedBy' => $ME] : []); $rows[] = $nr; $S['items'][$sid]['cardNote'] = noteKey($nr); }
                            else unset($S['items'][$sid]['cardNote']);
                            commit('sponsor', $rows);
                        }
                        if (!$kept) foreach ($S['no'] as $k => $x) if ((int) ($x['at'] ?? 0) === (int) $it['done'] && normName((string) ($x['name'] ?? '')) === normName((string) $it['name'])) { if ($nt !== '') $S['no'][$k]['note'] = $nt; else unset($S['no'][$k]['note']); }
                    }
                }
                if (!$kept && array_key_exists('why', $body)) {
                    $why = clean($body['why'] ?? '', 160); $old = (string) ($it['reason'] ?? '');
                    if ($why !== $old) { $chg['why'] = [$old, $why]; $S['items'][$sid]['reason'] = $why;
                        foreach ($S['no'] as $k => $x) if ((int) ($x['at'] ?? 0) === (int) $it['done'] && normName((string) ($x['name'] ?? '')) === normName((string) $it['name'])) $S['no'][$k]['why'] = $why; }
                }
                $webNow = null;
                if (array_key_exists('web', $body) && function_exists('webFind')) {
                    $on = !empty($body['web']); $e = webFind($sid, $kept ? $card : '', $kept ? '' : (string) $it['name']);
                    if ($on && !$e) {
                        $it2 = $S['items'][$sid];
                        webPut(['name' => $live ? (string) $R['name'] : (string) $it['name'], 'site' => $live && trim((string) ($R['site'] ?? '')) !== '' ? (string) $R['site'] : (string) ($it['site'] ?? ''), 'by' => $ME, 'at' => $now,
                            'state' => $kept ? 'kept' : 'rejected', 'card' => $kept && $live ? $card : '', 'sid' => $sid, 'seen' => $it['seen'] ?? [], 'note' => $kept ? (string) ($it2['note'] ?? '') : trim((string) ($it2['reason'] ?? '') . (($it2['note'] ?? '') !== '' ? ': ' . $it2['note'] : ''))]);
                        $chg['web'] = [false, true];
                    } elseif (!$on && $e) { webDropKey((string) $e['k'], $ME); $chg['web'] = [true, false]; }
                    if ($on) $S['items'][$sid]['web'] = 1; else unset($S['items'][$sid]['web']);
                    $webNow = $on;
                }
                if (!$chg) { $W = function_exists('webRead') ? webRead()['items'] : []; return ['ok' => true, 'same' => true, 'item' => sgDecView($S['items'][$sid], sgWork([$S['items'][$sid]])[$sid] ?? null, $W, $ME, $ROLE)]; }
                $S['items'][$sid]['edits'][] = ['at' => $now, 'by' => $ME, 'chg' => array_keys($chg)];
                sgSave($S); sgLog(['at' => $now, 'by' => $ME, 'do' => 'edit', 'sid' => $sid, 'name' => $it['name'], 'was' => $it['state'], 'chg' => $chg]);
                $W = function_exists('webRead') ? webRead()['items'] : [];
                return ['ok' => true, 'sid' => $sid, 'changed' => array_keys($chg), 'web' => $webNow, 'item' => sgDecView($S['items'][$sid], sgWork([$S['items'][$sid]])[$sid] ?? null, $W, $ME, $ROLE)];
            });
        });
    }
    if ($action === 'sgreject') {
        $why = clean($body['why'] ?? '', 160); $note = clean($body['note'] ?? '', 1000); $web = !empty($body['web']);
        /* 11 Dec: the desk's lock too (a duplicate's sightings go onto the card it doubles: Repeat advertisers above) */
        return withLock(fn() => sgLocked(function () use ($sid, $why, $note, $ME, $web) {
            $S = sgRead(); $it = $S['items'][$sid] ?? null; if (!$it) fail('No such suggestion.', 404);
            if ($it['state'] !== 'new') fail($it['state'] === 'kept' ? 'Already kept.' : 'Already rejected.', 409);
            $now = time(); $S['items'][$sid] = ['state' => 'rejected', 'by' => $ME, 'done' => $now, 'reason' => $why, 'note' => $note] + ($web ? ['web' => 1] : []) + $it; unset($S['items'][$sid]['lk']['scan']);
            $dupCard = ''; $rp = null;
            if (rpIsDupWhy($why)) { sync('sponsor', true); [$dupCard, $dr] = rpDupRows($it + ['sid' => $sid], recsAll('sponsor'), $now);
                if ($dupCard !== '') { $S['items'][$sid]['dupCard'] = $dupCard; if ($dr) commit('sponsor', $dr); $rp = rpRefresh([$dupCard]); } }
            foreach (sgKeys((string) $it['name'], (string) ($it['site'] ?? '')) as $k) $S['no'][$k] = ['name' => (string) $it['name'], 'why' => $why, 'by' => $ME, 'at' => $now] + ($note !== '' ? ['note' => $note] : []);
            sgSave($S); @file_put_contents(DATA_DIR . '/suggest.log', jline(['at' => $now, 'by' => $ME, 'do' => 'reject', 'sid' => $sid, 'name' => $it['name'], 'why' => $why, 'note' => $note, 'web' => $web]), FILE_APPEND | LOCK_EX);
            /* "Website needs work" ticked (9 Dec): still rejected, never a card or a Hot lead, but kept in Websites with the name, the website guess and where it was seen */
            if ($web && function_exists('webPut')) webPut(['name' => (string) $it['name'], 'site' => (string) ($it['site'] ?? ''), 'by' => $ME, 'at' => $now, 'state' => 'rejected', 'card' => '', 'sid' => $sid, 'seen' => $it['seen'] ?? [], 'note' => trim($why . ($note !== '' ? ': ' . $note : ''))]);
            return ['ok' => true, 'sid' => $sid, 'rejected' => true, 'waiting' => sgPending($S)] + ($dupCard !== '' ? ['dupCard' => $dupCard, 'repeat' => $rp] : []);
        }));
    }
    /* sglookup: Keep's first step, the look-up; the item stays in Suggested ("Looking up") until Claire adds it. A website typed in the
       sheet ("Look up again") replaces the guess. */
    if ($action === 'sglookup') {
        $site = trim((string) ($body['site'] ?? '')); if ($site !== '') { $site = okSite($site); if ($site !== '' && !preg_match('#^https?://#i', $site)) $site = 'https://' . $site; }
        $r = sgLocked(function () use ($sid, $site, $ME) {
            $S = sgRead(); $it = $S['items'][$sid] ?? null; if (!$it) fail('No such suggestion.', 404);
            if ($it['state'] !== 'new') fail($it['state'] === 'kept' ? 'Already kept.' : 'Already rejected.', 409);
            $now = time(); $v = sgLkView($it['lk'] ?? null, $now);
            if (($v['state'] ?? '') === 'running' && $site === '') return ['ok' => true, 'sid' => $sid, 'lk' => $v];   /* already looking */
            if ($site !== '') $S['items'][$sid]['site'] = $site;
            $S['items'][$sid]['lk'] = ['state' => 'running', 'at' => $now, 'by' => $ME]; sgSave($S);
            @file_put_contents(DATA_DIR . '/suggest.log', jline(['at' => $now, 'by' => $ME, 'do' => 'lookup', 'sid' => $sid, 'name' => $it['name'], 'site' => $site]), FILE_APPEND | LOCK_EX);
            return ['ok' => true, 'sid' => $sid, 'lk' => sgLkView($S['items'][$sid]['lk'], $now), 'site' => (string) $S['items'][$sid]['site']];
        });
        sgKick(); return $r;
    }
    /* sgkeep ("Add to the pipeline"): only once the look-up has answered (or given up). The fields as Claire checked them; her note. The
       Local advertisers add for each place it was seen (the desk's lock, then the queue's), then the blank fields filled, the look-up's
       note and hers. */
    $in = ['site' => trim((string) ($body['site'] ?? '')), 'phone' => clean($body['phone'] ?? '', 40), 'email' => strtolower(clean($body['email'] ?? '', 120)), 'kind' => clean($body['kind'] ?? '', 60), 'about' => clean($body['about'] ?? '', 300)];
    $note = clean($body['note'] ?? '', 1000); $web = !empty($body['web']);
    if ($in['site'] !== '') { $in['site'] = okSite($in['site']); if ($in['site'] !== '' && !preg_match('#^https?://#i', $in['site'])) $in['site'] = 'https://' . $in['site']; }
    if ($in['phone'] !== '' && digits10($in['phone']) === '') fail('That phone does not look right.');
    if ($in['email'] !== '' && !filter_var($in['email'], FILTER_VALIDATE_EMAIL)) fail('That email does not look right.');
    $res = withLock(function () use ($sid, $ME, $in, $note, $web) {
        return sgLocked(function () use ($sid, $ME, $in, $note, $web) {
            $S = sgRead(); $it = $S['items'][$sid] ?? null; if (!$it) fail('No such suggestion.', 404);
            if ($it['state'] !== 'new') fail($it['state'] === 'kept' ? 'Already kept.' : 'Already rejected.', 409);
            $now = time(); $lk = $it['lk'] ?? null; $v = sgLkView($lk, $now);
            if (!$v) fail('Look it up first: Keep looks the company up before it goes on the pipeline.', 409);
            if ($v['state'] === 'running') fail('Still looking it up. Give it a minute.', 409);
            $f = ($v['state'] === 'done' ? ($lk['f'] ?? null) : null) ?: ['site' => '', 'phone' => '', 'email' => '', 'kind' => '', 'about' => ''];
            $kind = $in['kind'] !== '' ? $in['kind'] : (string) ($it['kind'] ?? '');
            $id = ''; $res = null; $made = false; $restored = false;
            /* 9 Dec .8: kept again after an Undo took its card off: that same card comes back (leadback), so it stays one card with its history */
            $uc = (string) ($it['undo']['card'] ?? ''); if ($uc !== '') { $UR = recsAll('sponsor')[$uc] ?? null;
                if ($UR && !empty($UR['off'])) { commit('sponsor', [['t' => W('sponsor')['T']['back'], 'id' => $uc, 'by' => $ME, 'at' => $now, 'sg' => $sid]]); $id = $uc; $restored = true; }
                elseif ($UR) $id = $uc; }
            foreach ($it['seen'] as $y) {
                $b = $y + ['auto' => 1];
                if ($id !== '') $b['id'] = $id; else $b += ['name' => $it['name'], 'site' => $in['site'], 'phone' => $in['phone'], 'kind' => $kind];
                try { $r = adSeen($b, $ME, false); } catch (DeskFail $e) { $r = ['ok' => false, 'error' => $e->getMessage()]; }
                if (empty($r['ok'])) { if ($id === '' && ($b['site'] ?? '') !== '') { unset($b['site']); try { $r = adSeen($b, $ME, false); } catch (DeskFail $e) { $r = ['ok' => false, 'error' => $e->getMessage()]; } } }
                if (empty($r['ok'])) { if ($id === '') fail((string) ($r['error'] ?? 'It was not added.'), 409); continue; }
                if ($id === '') { $id = (string) $r['id']; $res = $r; $made = !empty($r['new']); }
            }
            /* the blanks on the card filled (a card already on the desk keeps everything a person typed), the look-up's note, then hers */
            sync('sponsor', true); $R = recs('sponsor')[$id] ?? []; $rows = []; $day = date('M j', $now);
            $who = fn(string $k) => ($in[$k] !== '' && $in[$k] === (string) ($f[$k] ?? '')) ? AUTO_BY : $ME;
            $src = fn(string $k) => $who($k) === AUTO_BY ? 'Their website (' . (string) ($f[$k . 'Where'] ?? 'home page') . '), looked up ' . $day : 'Added by ' . $ME . ' when kept from Suggested, ' . $day;
            if ($in['site'] !== '' && trim((string) ($R['site'] ?? '')) === '') $rows[] = ['t' => 'site', 'id' => $id, 'site' => $in['site'], 'by' => $who('site'), 'at' => $now];
            $fill = []; if ($in['about'] !== '' && trim((string) ($R['about'] ?? '')) === '') $fill['about'] = $in['about']; if ($kind !== '' && trim((string) ($R['kind'] ?? '')) === '') $fill['kind'] = $kind;
            if ($fill) $rows[] = ['t' => 'fill', 'id' => $id, 'f' => $fill, 'by' => $who('about'), 'at' => $now];
            if ($in['email'] !== '' && !in_array($in['email'], recEmails($R), true) && !recEmails($R)) $rows[] = ['t' => 'contact', 'id' => $id, 'contact' => ['name' => '', 'email' => $in['email'], 'phone' => '', 'pos' => 'General email', 'src' => $src('email')], 'by' => $who('email'), 'at' => $now];
            if ($in['phone'] !== '' && !in_array(digits10($in['phone']), recPhones($R), true) && !recPhones($R)) $rows[] = ['t' => 'contact', 'id' => $id, 'contact' => ['name' => '', 'email' => '', 'phone' => $in['phone'], 'pos' => 'Main phone', 'src' => $src('phone')], 'by' => $who('phone'), 'at' => $now];
            $rows[] = ['t' => 'note', 'id' => $id, 'note' => sgLkNote($v['state'] === 'done' ? $lk : $v, $ME), 'by' => AUTO_BY, 'at' => $now];
            if ($note !== '') $rows[] = ['t' => 'note', 'id' => $id, 'note' => $note, 'by' => $ME, 'at' => $now + 1];
            commit('sponsor', $rows);
            $scan = $v['state'] === 'done' ? ($lk['scan'] ?? null) : null;
            $S['items'][$sid] = ['state' => 'kept', 'by' => $ME, 'done' => $now, 'card' => $id, 'note' => $note, 'made' => ($made || $restored) ? 1 : 0] + ($web ? ['web' => 1] : []) + $it; unset($S['items'][$sid]['lk']['scan'], $S['items'][$sid]['undo']);
            sgSave($S); @file_put_contents(DATA_DIR . '/suggest.log', jline(['at' => $now, 'by' => $ME, 'do' => 'keep', 'sid' => $sid, 'name' => $it['name'], 'card' => $id, 'new' => $made, 'lk' => $v['state'], 'note' => $note, 'web' => $web] + ($restored ? ['back' => true] : [])), FILE_APPEND | LOCK_EX);
            /* "Website needs work" ticked (9 Dec): the card is on the desk as always, and also listed in Websites (with its card link) */
            if ($web && function_exists('webPut')) webPut(['name' => (string) ($res['name'] ?? $it['name']), 'site' => $in['site'] !== '' ? $in['site'] : (string) ($it['site'] ?? ''), 'by' => $ME, 'at' => $now, 'state' => 'kept', 'card' => $id, 'sid' => $sid, 'seen' => $it['seen'] ?? [], 'note' => $note]);
            return ['ok' => true, 'sid' => $sid, 'id' => $id, 'new' => $made, 'found' => $v['state'] === 'done', 'name' => (string) ($res['name'] ?? $it['name']), 'waiting' => sgPending($S), '_scan' => $scan, '_auto' => ['at' => $now, 'site' => $in['site'], 'found' => null, 'how' => (string) ($f['siteHow'] ?? ''), 'tried' => 0, 'hunter' => false, 'before' => 1]];
        });
    });
    /* the website read onto the card (what the card shows under the look-up), and no second look-up after adding: it was just looked up */
    $R = recs('sponsor')[$res['id']] ?? null;
    if ($R && ($res['new'] || !isset(jread('scans.json', [])[$res['id']]))) { try { scanAndSave($R, 'auto', ['site' => $res['_scan'], 'auto' => $res['_auto']]); } catch (Throwable $e) { error_log('peak desk suggest keep scan: ' . $e->getMessage()); } }
    $fh = $res['new'] ? @fopen(DATA_DIR . '/lookup-queue.lock', 'c') : null;
    if ($fh) { flock($fh, LOCK_EX); try { $q = jread('lookup-queue.json', []); if (isset($q['sponsor:' . $res['id']])) { unset($q['sponsor:' . $res['id']]); jwrite('lookup-queue.json', $q); } } finally { flock($fh, LOCK_UN); fclose($fh); } }
    unset($res['_scan'], $res['_auto']); return $res;
}

/* ---- Repeat advertisers (11 Dec 2026, Matthew: "Shes rejected some stuff based on duplicates. But what that tells me is that those people
   are advertising multiples times a day or multiples times a week which means they are willing to spend money into advertising so in those
   particular leads can you move their rating up. or leave some sort or notation that they are marketing multiple times a day or both").
   A card's ad sightings (its `seen`, the paid kinds only: radio, print, mailers, billboards, online ads, local news; a sponsor page or a
   chamber listing is not an ad) are counted: each sighting once (the radio finder's "(heard 3 times)" counts 3), on how many days, where.
   Seen 2+ times = a repeat advertiser: one note on the card by J.A.R.V.I.S. ("Repeat advertiser: heard 6 times on 4 days (...)"), rewritten
   in place when the count changes (the old one taken off, never a second one), a "Repeat advertiser ×N" badge on the card and in To contact /
   Hot leads (shape() in desk.php sends `rpt`), and hot-rank.json re-sorted: repeat advertisers first (more days, then more times), the rest
   in the order they had. It updates whenever a sighting lands on a card (a finder's sighting of a company already on the desk, Keep, a
   sighting added by hand) and when Claire rejects a find as a duplicate: that find's sightings go onto the card it doubles (the one it was
   linked to, the same name, or a confident spelling match: rpMatch), then the count. A removed card, or one Matthew took out of the hot
   leads (a note saying so), gets nothing and is never brought back. The note row carries rpt: 1 so it is nobody's work (no by-person count,
   no "someone worked it" for Undo Keep). Nothing is emailed; the Outbox's Hot list follows hot-rank.json as it always has. ---- */
const RP_TYPES = ['radio', 'gazette', 'indy', 'mag', 'mailer', 'nextdoor', 'billboard', 'meta', 'google', 'news'];
const RP_HEAD = 'Repeat advertiser:';
const RP_LABEL = ['gazette' => 'The Gazette', 'indy' => 'The Indy', 'mag' => 'a local magazine', 'mailer' => 'a mailer', 'nextdoor' => 'Nextdoor', 'billboard' => 'a billboard', 'meta' => 'Meta ads', 'google' => 'Google ads', 'radio' => 'radio', 'news' => 'local news'];
/* a card Matthew took out of the hot leads (a chain, a national brand): never ranked or noted again */
function rpOut(array $R): bool {
    if (!empty($R['off'])) return true;
    foreach ((array) ($R['notes'] ?? []) as $n) if (preg_match('/removed from (the )?hot leads/i', (string) ($n['note'] ?? ''))) return true;
    return false;
}
function rpTimes(array $y): int { return preg_match('/\((?:heard|seen|aired|played) (\d{1,3}) times?\)/i', (string) ($y['note'] ?? ''), $m) ? max(1, (int) $m[1]) : 1; }
function rpSource(array $y): string {
    $t = (string) ($y['type'] ?? ''); $n = trim((string) ($y['note'] ?? ''));
    if (in_array($t, ['radio', 'news'], true) && preg_match('/^([^,:]{2,40})[,:]/', $n, $m)) return trim($m[1]);
    return RP_LABEL[$t] ?? $t;
}
/* one play once: the radio finder's line is "<station>, <day>, <time>: '<words>'" (the same play written twice counts once) */
function rpKey(array $y): string {
    $n = trim((string) ($y['note'] ?? '')); if (preg_match('/^(.{0,60}?\d{1,2}:\d{2}\s*[ap]\.?m\.?)/i', $n, $m)) $n = $m[1];
    return strtolower((string) ($y['type'] ?? '') . '|' . (string) ($y['date'] ?? '') . '|' . trim((string) ($y['link'] ?? '')) . '|' . $n);
}
/* the count on a card's own sightings (plus $more not on it yet): null when under 2 or the card is out */
function rpStats(array $R, array $more = []): ?array {
    if (rpOut($R)) return null;
    $k = []; foreach (array_merge((array) ($R['seen'] ?? []), $more) as $y) {
        if (!is_array($y) || !in_array((string) ($y['type'] ?? ''), RP_TYPES, true) || !okDay((string) ($y['date'] ?? ''))) continue;
        $kk = rpKey($y); $k[$kk] = ['n' => max($k[$kk]['n'] ?? 0, rpTimes($y)), 'd' => (string) $y['date'], 's' => rpSource($y), 'r' => ($y['type'] ?? '') === 'radio'];
    }
    $n = array_sum(array_column($k, 'n')); if ($n < 2) return null;
    $days = array_values(array_unique(array_column($k, 'd'))); sort($days);
    $src = []; foreach ($k as $x) $src[$x['s']] = ($src[$x['s']] ?? 0) + $x['n']; arsort($src);
    $radio = count(array_filter($k, fn($x) => $x['r']));
    return ['n' => $n, 'd' => count($days), 'src' => array_keys($src), 'first' => $days[0], 'last' => end($days), 'verb' => $radio === count($k) ? 'heard' : ($radio ? 'seen or heard' : 'seen')];
}
function rpDays(string $a, string $b): string {
    $A = strtotime($a); $B = strtotime($b);
    if ($a === $b) return date('j M', $A);
    return date('M', $A) === date('M', $B) ? date('j', $A) . '-' . date('j M', $B) : date('j M', $A) . ' - ' . date('j M', $B);
}
function rpNote(array $st): string {
    $src = array_slice($st['src'], 0, 4); $more = count($st['src']) - count($src);
    $where = implode(', ', $src) . ($more > 0 ? ' and ' . $more . ' more' : '');
    return RP_HEAD . ' ' . $st['verb'] . ' ' . $st['n'] . ' times ' . ($st['d'] === 1 ? 'in one day' : 'on ' . $st['d'] . ' days') . ' (' . $where . '), ' . rpDays($st['first'], $st['last']) . '. '
        . ($st['d'] === 1 ? 'They pay to advertise more than once a day.' : 'They pay for advertising regularly.');
}
/* the card's own repeat note(s), by J.A.R.V.I.S. */
function rpNotesOf(array $R): array { return array_values(array_filter((array) ($R['notes'] ?? []), fn($n) => (string) ($n['by'] ?? '') === SG_BY && str_starts_with((string) ($n['note'] ?? ''), RP_HEAD))); }
/* the rows that bring one card's note up to date ([] when it already is) */
function rpRows(string $id, array $R, int $now): array {
    $T = W('sponsor')['T']; $st = rpStats($R); $want = $st ? rpNote($st) : ''; $have = rpNotesOf($R);
    if (rpOut($R)) return [];   /* a removed or chain card keeps whatever it had; nothing new */
    if (count($have) === 1 && (string) $have[0]['note'] === $want) return [];
    if (!$have && $want === '') return [];
    $rows = []; foreach ($have as $n) $rows[] = ['t' => $T['notedel'], 'id' => $id, 'nk' => (string) $n['k'], 'by' => SG_BY, 'at' => $now, 'rpt' => 1];
    if ($want !== '') $rows[] = ['t' => $T['note'], 'id' => $id, 'note' => $want, 'by' => SG_BY, 'at' => $now, 'rpt' => 1];
    return $rows;
}
/* hot-rank.json re-sorted (inside the desk's lock): repeat advertisers first, more days then more times, then the order they had; a card
   joins the ranking when it is a repeat advertiser at To contact. Returns [changed, rank]. */
function rpRank(?array $X = null, bool $write = true): array {
    $X = $X ?? recsAll('sponsor');
    $H0 = jread('hot-rank.json', []); $H = [];
    foreach ((is_array($H0) ? $H0 : []) as $id => $v) { $r = is_numeric($v) ? (int) $v : (is_array($v) && is_numeric($v['rank'] ?? null) ? (int) $v['rank'] : 0); if ($r > 0) $H[(string) $id] = $r; }
    $ids = array_keys($H); $st = [];
    foreach ($X as $id => $R) { $id = (string) $id; $s = rpStats($R); if (!$s) continue; $st[$id] = $s; if (!isset($H[$id]) && (string) ($R['stage'] ?? '') === 'new' && (string) ($R['list'] ?? '') !== 'renew') $ids[] = $id; }
    $ids = array_values(array_unique($ids));
    $key = fn(string $id) => isset($st[$id]) ? [0, -$st[$id]['d'], -$st[$id]['n'], $H[$id] ?? PHP_INT_MAX, (string) ($X[$id]['name'] ?? '')] : [1, 0, 0, $H[$id] ?? PHP_INT_MAX, (string) ($X[$id]['name'] ?? '')];
    usort($ids, fn($a, $b) => $key($a) <=> $key($b));
    $out = []; foreach ($ids as $i => $id) $out[$id] = $i + 1;
    $changed = $out !== $H;
    if ($changed && $write && !jwrite('hot-rank.json', $out)) throw new RuntimeException('Could not save the lead ranking.');
    return [$changed, $out];
}
/* bring the notes of these cards (all of them with null) and the ranking up to date; inside the desk's lock. Returns what changed. */
function rpRefresh(?array $ids = null): array {
    sync('sponsor', true); $X = recsAll('sponsor'); $now = time(); $rows = []; $noted = [];
    foreach ($ids === null ? array_keys($X) : array_unique(array_map('strval', $ids)) as $id) { $R = $X[$id] ?? null; if (!$R) continue; $r = rpRows((string) $id, $R, $now); if ($r) { $rows = array_merge($rows, $r); $noted[] = (string) $id; } }
    if ($rows) { commit('sponsor', $rows); $X = recsAll('sponsor'); }
    [$ch] = rpRank($X);
    return ['notes' => $noted, 'rankChanged' => $ch];
}
/* the badge and the line for the page (shape() in desk.php) */
function rpOf(array $R): ?array { $s = rpStats($R); return $s ? ['n' => $s['n'], 'd' => $s['d'], 'src' => array_slice($s['src'], 0, 4), 'first' => $s['first'], 'last' => $s['last'], 'line' => rpNote($s)] : null; }

/* which live card a find doubles, by its name: the same name (dupesOf), else one confident spelling match. Radio names come through a
   transcription ("Olson" / "Olsen", "Scales and Tales" / "Scales & Tails", "Kratos" / "Kratos Health"): the words that name the business are
   compared (the endings Firm, LLC, Health, Law ... set aside), letters only, allowing one slip in a short name and two in a long one, or the
   shorter name being the start of the longer. Two different cards that fit about as well = unsure: nothing is matched. */
const RP_GEN = ['and', 'of', 'the', 'firm', 'health', 'group', 'services', 'service', 'center', 'centre', 'law', 'lawyer', 'lawyers', 'attorney', 'attorneys', 'office', 'offices', 'agency', 'studio', 'shop', 'store', 'clinic', 'colorado', 'springs', 'cos', 'plumbing', 'heating', 'cooling', 'restaurant', 'bar', 'grill', 'coffee', 'dental', 'insurance', 'realty', 'real', 'estate', 'auto', 'automotive', 'team', 'inc', 'llc', 'co', 'corp', 'company', 'calculated', 'radio'];
const RP_FILL = ['and', 'of', 'the', 'inc', 'llc', 'co', 'corp', 'company', 'colorado', 'springs', 'cos', 'calculated', 'radio', 'team'];
function rpToks(string $n): array {
    $n = strtolower(str_replace(['&', '+'], ' and ', $n)); $n = preg_replace('/\.(com|org|net|us)\b/', ' ', $n) ?? '';
    $n = preg_replace(['/\brealty\b/', '/\bautomotive\b/', '/\bcentre\b/', '/\blawyers?\b|\battorneys?\b/'], ['real estate', 'auto', 'center', 'law'], $n) ?? $n;
    $n = preg_replace("/['’`]s?\b/u", '', $n) ?? ''; $n = preg_replace('/[^a-z0-9]+/', ' ', $n) ?? '';
    return array_map(fn($w) => strlen($w) > 3 && str_ends_with($w, 's') && !str_ends_with($w, 'ss') ? substr($w, 0, -1) : $w, array_values(array_filter(explode(' ', $n), 'strlen')));
}
function rpCore(string $n): array { static $memo = []; if (isset($memo[$n])) return $memo[$n]; if (count($memo) > 5000) $memo = []; return $memo[$n] = rpCore0($n); }
function rpCore0(string $n): array { $t = rpToks($n); $c = array_values(array_filter($t, fn($w) => !in_array($w, RP_GEN, true))); return $c ?: $t; }
/* how far apart two names are (0 the same .. 2), null = not the same business */
/* $strict (the finders' own finds, no person looking): no "start of the longer name" matches, fewer slips allowed */
function rpScore(string $x, string $y, bool $strict = false): ?float {
    $a = rpCore($x); $b = rpCore($y); $A = implode('', $a); $B = implode('', $b);
    if ($A === '' || $B === '') return null;
    /* the trade words set aside must not disagree: "Premier Auto" is not "Premier Insurance" (one name's may add to the other's) */
    $ga = array_diff(array_intersect(rpToks($x), RP_GEN), RP_FILL); $gb = array_diff(array_intersect(rpToks($y), RP_GEN), RP_FILL);
    if (array_diff($ga, $gb) && array_diff($gb, $ga)) return null;
    if (implode('', rpToks($x)) === implode('', rpToks($y))) return 0.0;
    if ($A === $B) return $strict && $ga != $gb && strlen($A) < 6 ? null : 0.0;
    if ($strict) { $e = levenshtein($A, $B); $m = min(strlen($A), strlen($B)); return ($m >= 14 && $e <= 2) || ($m >= 8 && $e <= 1) || ($m >= 5 && $e <= 1 && $ga && !array_diff($ga, $gb) && !array_diff($gb, $ga)) ? (float) $e : null; }   /* the same trade words (Plumbing and Heating) back up a short name's one slip */
    [$sh, $lo] = strlen($A) <= strlen($B) ? [$a, $b] : [$b, $a]; $S = implode('', $sh);
    for ($k = 1; $k <= count($lo); $k++) {
        $L = implode('', array_slice($lo, 0, $k)); if (strlen($L) >= strlen($S) + 3) break;
        if ($L === $S && strlen($S) >= 6) return 0.5;
        $tol = strlen($S) >= 10 ? 2 : (strlen($S) >= 6 ? 1 : 0);
        if ($tol && $k < count($lo) && abs(strlen($L) - strlen($S)) <= $tol && levenshtein($L, $S) <= $tol) return 1 + levenshtein($L, $S) * 0.5;
    }
    $e = levenshtein($A, $B); $m = min(strlen($A), strlen($B)); $tol = $m >= 10 ? 2 : ($m >= 5 ? 1 : 0);
    return $e <= $tol ? (float) $e : null;
}
/* ['id' => card or '', 'how' => exact|linked|spelling|unsure|none, 'cands' => [[id, name, score] ...]]; $X = every sponsor card */
function rpMatch(array $X, string $name, string $site = '', string $linked = '', bool $strict = false): array {
    if ($linked !== '' && isset($X[$linked])) return ['id' => $linked, 'how' => 'linked', 'cands' => []];
    $d = dupesOf($X, $name, '', $site, ''); if ($d) return ['id' => (string) $d[0]['id'], 'how' => 'exact', 'cands' => []];
    $sc = []; foreach ($X as $id => $R) { $s = rpScore($name, (string) ($R['name'] ?? ''), $strict); if ($s !== null) $sc[] = [(string) $id, (string) $R['name'], $s]; }
    if (!$sc) return ['id' => '', 'how' => 'none', 'cands' => []];
    usort($sc, fn($p, $q) => $p[2] <=> $q[2] ?: strcmp($p[1], $q[1]));
    $b = $sc[0]; $bc = implode('', rpCore($b[1]));
    $rivals = array_filter(array_slice($sc, 1), fn($x) => $x[2] <= $b[2] + 1 && implode('', rpCore($x[1])) !== $bc);
    if ($b[2] > 0 && $rivals) return ['id' => '', 'how' => 'unsure', 'cands' => array_slice($sc, 0, 4)];
    return ['id' => $b[0], 'how' => $b[2] == 0 ? 'exact' : 'spelling', 'cands' => array_slice($sc, 0, 4)];
}
/* a find Claire rejected as a duplicate: its sightings onto the card it doubles (inside both locks). Returns [card, rows] or ['', []]. */
function rpDupRows(array $it, array $X, int $now): array {
    $m = rpMatch($X, (string) ($it['name'] ?? ''), (string) ($it['site'] ?? ''), (string) ($it['desk']['id'] ?? ''));
    $cid = $m['id']; if ($cid === '' || !isset($X[$cid]) || rpOut($X[$cid])) return ['', [], $m];
    $have = array_map('adSeenKey', (array) ($X[$cid]['seen'] ?? [])); $rows = [];
    foreach ((array) ($it['seen'] ?? []) as $y) { if (!is_array($y)) continue; $s = ['type' => (string) ($y['type'] ?? ''), 'link' => (string) ($y['link'] ?? ''), 'note' => (string) ($y['note'] ?? ''), 'date' => (string) ($y['date'] ?? ''), 'auto' => 1];
        if (!isset(AD_SRC[$s['type']]) || in_array(adSeenKey($s), $have, true)) continue; $have[] = adSeenKey($s);
        $rows[] = ['t' => 'seen', 'id' => $cid, 'seen' => $s, 'by' => SG_BY, 'at' => $now, 'dup' => (string) ($it['sid'] ?? '')]; }
    return [$cid, $rows, $m];
}
function rpIsDupWhy(string $why): bool { return (bool) preg_match('/d+up|dupl|doubl|already (on|in)|same as/i', $why); }   /* "dduplicate" (a typo on live) counts */

/* php desk.php repeatads [--go] (11 Dec 2026, one-off): every find Claire rejected as a duplicate has its sightings put on the card it
   doubles (rpDupRows), then every card's note and the ranking brought up to date (rpRefresh). Without --go: what it would do. */
function rpOneOff(bool $go): array {
    return withLock(function () use ($go) {
        sync('sponsor', true); $X = recsAll('sponsor');
        return sgLocked(function () use ($go, $X) {
            $S = sgRead(); $now = time(); $rows = []; $matched = []; $unsure = []; $skipped = []; $more = [];
            foreach ($S['items'] as $sid => $it) {
                if (($it['state'] ?? '') !== 'rejected' || !rpIsDupWhy((string) ($it['reason'] ?? ''))) continue;
                [$cid, $r, $m] = rpDupRows($it + ['sid' => (string) $sid], $X, $now);
                if ($cid === '') {
                    $c = $m['id'] !== '' && isset($X[$m['id']]) ? $X[$m['id']] : null;
                    if ($c) $skipped[] = ['name' => (string) $it['name'], 'card' => (string) $c['name'], 'why' => !empty($c['off']) ? 'card removed' : 'taken out of hot leads'];
                    else $unsure[] = ['name' => (string) $it['name'], 'how' => $m['how'], 'cands' => array_map(fn($x) => $x[1], $m['cands'])];
                    continue;
                }
                $matched[] = ['name' => (string) $it['name'], 'card' => (string) $X[$cid]['name'], 'id' => $cid, 'how' => $m['how'], 'new' => count($r)];
                foreach ($r as $x) { $dup = false; foreach ($rows as $y) if ($y['id'] === $x['id'] && adSeenKey($y['seen']) === adSeenKey($x['seen'])) $dup = true; if (!$dup) { $rows[] = $x; $more[$cid][] = $x['seen']; } }
            }
            $top = [];
            foreach ($X as $id => $R) { $st = rpStats($R, $more[$id] ?? []); if ($st) $top[] = ['id' => (string) $id, 'name' => (string) $R['name'], 'stage' => (string) $R['stage'], 'line' => rpNote($st), 'n' => $st['n'], 'd' => $st['d']]; }
            usort($top, fn($a, $b) => [$b['d'], $b['n'], $a['name']] <=> [$a['d'], $a['n'], $b['name']]);
            $res = ['ok' => true, 'go' => $go, 'sightings' => count($rows), 'matched' => $matched, 'unsure' => $unsure, 'skipped' => $skipped, 'repeat' => $top];
            if ($go) { if ($rows) commit('sponsor', $rows); $res['refresh'] = rpRefresh(null); }
            return $res;
        });
    });
}
