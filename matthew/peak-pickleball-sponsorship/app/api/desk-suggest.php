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
    foreach ($keys as $k) if (isset($S['no'][$k])) return ['ok' => true, 'queued' => false, 'why' => 'rejected'];
    /* already on the desk: a removed company never comes back this way; one that already has this very sighting needs nothing */
    $d = dupesOf($X, $name, '', $site, ''); $live = array_values(array_filter($d, fn($y) => !$y['removed']));
    if (!$live && $d) return ['ok' => true, 'queued' => false, 'why' => 'removed'];
    if ($live) { $cid = (string) $live[0]['id']; foreach ($X[$cid]['seen'] ?? [] as $y) if (adSeenKey($y) === $sk) return ['ok' => true, 'queued' => false, 'why' => 'on desk'];
        foreach ($rows as $y) if (($y['id'] ?? '') === $cid && adSeenKey($y['seen']) === $sk) return ['ok' => true, 'queued' => false, 'why' => 'on desk'];
        $rows[] = ['t' => 'seen', 'id' => $cid, 'seen' => $seen + ['auto' => 1], 'by' => SG_BY, 'at' => time()];
        return ['ok' => true, 'queued' => false, 'why' => 'on desk', 'card' => $cid, 'filed' => true]; }
    foreach ($S['items'] as $sid => $it) {
        if (!array_intersect($keys, sgKeys((string) $it['name'], (string) ($it['site'] ?? '')))) continue;
        $has = false; foreach ($it['seen'] as $y) if (adSeenKey($y) === $sk) $has = true;
        if (($it['state'] ?? '') === 'new') {
            if (!$has && count($it['seen']) < SG_MAX_SEEN) { $S['items'][$sid]['seen'][] = $seen; if (($it['site'] ?? '') === '' && $site !== '') $S['items'][$sid]['site'] = $site; }
            return ['ok' => true, 'queued' => false, 'why' => 'waiting', 'sid' => (string) $sid];
        }
        if ($has) return ['ok' => true, 'queued' => false, 'why' => 'kept'];
    }
    $sid = substr(sha1('sg|' . $name . '|' . $sk . '|' . microtime()), 0, 10);
    if (!$dry) $S['items'][$sid] = ['sid' => $sid, 'name' => $name, 'site' => $site, 'kind' => clean($x['kind'] ?? '', 60), 'why' => clean($x['why'] ?? '', 160),
        'src' => clean($x['src'] ?? '', 240), 'finder' => clean($x['finder'] ?? '', 20), 'seen' => [$seen], 'at' => time(), 'state' => 'new',
        'desk' => $live ? ['id' => $live[0]['id'], 'name' => $live[0]['name']] : null];
    return ['ok' => true, 'queued' => true, 'sid' => $sid];
}
/* php desk.php adseen-auto: a finder's whole batch */
function sgAddMany(array $rows, bool $dry): array {
    return withLock(function () use ($rows, $dry) {
        sync('sponsor', true); $X = recs('sponsor');
        return sgLocked(function () use ($rows, $dry, $X) {
            $S = sgRead(); $out = []; $cr = [];
            foreach (array_slice($rows, 0, 500) as $i => $x) $out[] = ['i' => $i] + (is_array($x) ? sgAddOne($x, $S, $X, $dry, $cr) : ['ok' => false, 'error' => 'not an object']);
            if (!$dry) { sgSave($S); if ($cr) commit('sponsor', $cr); }
            return ['ok' => true, 'dry' => $dry, 'waiting' => sgPending($S), 'onCards' => count($cr), 'rows' => $out];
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
            if ($go && $out) { if ($rows) commit('sponsor', $rows); sgSave($S); }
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
                    if (!empty($r['sg']) || $by === AUTO_BY || $t === 'seen') continue;               /* ours, the look-up's, a sighting */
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
        $out = ['ok' => true, 'items' => array_slice($o, 0, 400), 'n' => count($o), 'kept' => $k, 'rejected' => $r, 'types' => AD_SRC];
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
                if (function_exists('webFind') && ($e = webFind($sid, $removed ? $card : '', '')) !== null) $webOut = webDropKey((string) $e['k']);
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
                    } elseif (!$on && $e) { webDropKey((string) $e['k']); $chg['web'] = [true, false]; }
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
        return sgLocked(function () use ($sid, $why, $note, $ME, $web) {
            $S = sgRead(); $it = $S['items'][$sid] ?? null; if (!$it) fail('No such suggestion.', 404);
            if ($it['state'] !== 'new') fail($it['state'] === 'kept' ? 'Already kept.' : 'Already rejected.', 409);
            $now = time(); $S['items'][$sid] = ['state' => 'rejected', 'by' => $ME, 'done' => $now, 'reason' => $why, 'note' => $note] + ($web ? ['web' => 1] : []) + $it; unset($S['items'][$sid]['lk']['scan']);
            foreach (sgKeys((string) $it['name'], (string) ($it['site'] ?? '')) as $k) $S['no'][$k] = ['name' => (string) $it['name'], 'why' => $why, 'by' => $ME, 'at' => $now] + ($note !== '' ? ['note' => $note] : []);
            sgSave($S); @file_put_contents(DATA_DIR . '/suggest.log', jline(['at' => $now, 'by' => $ME, 'do' => 'reject', 'sid' => $sid, 'name' => $it['name'], 'why' => $why, 'note' => $note, 'web' => $web]), FILE_APPEND | LOCK_EX);
            /* "Website needs work" ticked (9 Dec): still rejected, never a card or a Hot lead, but kept in Websites with the name, the website guess and where it was seen */
            if ($web && function_exists('webPut')) webPut(['name' => (string) $it['name'], 'site' => (string) ($it['site'] ?? ''), 'by' => $ME, 'at' => $now, 'state' => 'rejected', 'card' => '', 'sid' => $sid, 'seen' => $it['seen'] ?? [], 'note' => trim($why . ($note !== '' ? ': ' . $note : ''))]);
            return ['ok' => true, 'sid' => $sid, 'rejected' => true, 'waiting' => sgPending($S)];
        });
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
