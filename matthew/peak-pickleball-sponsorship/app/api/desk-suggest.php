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
   by, done, card, reason, desk}}, no: {key: {name, why, by, at}}}. Kept and rejected items leave the list after 60 days; the rejected names stay. */
if (!defined('DESK')) { http_response_code(404); exit; }

const SG_ACTIONS = ['sglist', 'sgkeep', 'sgreject'];
const SG_MAX_SEEN = 12;

function sgMay(string $role): bool { return in_array($role, ['research', 'outreach', 'admin'], true); }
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

/* one find from a finder: ['ok', 'queued', 'why' (rejected | removed | waiting | kept | on desk), 'sid'] */
function sgAddOne(array $x, array &$S, array $X, bool $dry): array {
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
    if ($live) { foreach ($X[$live[0]['id']]['seen'] ?? [] as $y) if (adSeenKey($y) === $sk) return ['ok' => true, 'queued' => false, 'why' => 'on desk']; }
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
            $S = sgRead(); $out = [];
            foreach (array_slice($rows, 0, 500) as $i => $x) $out[] = ['i' => $i] + (is_array($x) ? sgAddOne($x, $S, $X, $dry) : ['ok' => false, 'error' => 'not an object']);
            if (!$dry) sgSave($S);
            return ['ok' => true, 'dry' => $dry, 'waiting' => sgPending($S), 'rows' => $out];
        });
    });
}

function sgAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (!sgMay($ROLE)) fail('Suggested is for Claire and Matthew.', 403);
    if ($action === 'sglist') {
        $S = sgRead(); $X = recs('sponsor'); $o = [];
        foreach ($S['items'] as $it) {
            if (($it['state'] ?? '') !== 'new') continue;
            if (!empty($it['desk']['id']) && (empty($X[$it['desk']['id']]) || !empty($X[$it['desk']['id']]['off']))) $it['desk'] = null;
            $it['last'] = max(array_map(fn($y) => (string) $y['date'], $it['seen'])); $o[] = $it;
        }
        /* a business seen in more places first, then the newest */
        usort($o, fn($a, $b) => [count($b['seen']), $b['last'], $b['at']] <=> [count($a['seen']), $a['last'], $a['at']]);
        $k = 0; $r = 0; foreach ($S['items'] as $it) { if (($it['state'] ?? '') === 'kept') $k++; elseif (($it['state'] ?? '') === 'rejected') $r++; }
        return ['ok' => true, 'items' => array_slice($o, 0, 400), 'n' => count($o), 'kept' => $k, 'rejected' => $r, 'types' => AD_SRC];
    }
    if (!$isPost) fail('POST required', 405);
    if ($ME === 'Claude Check') fail('This account only looks.', 403);
    $sid = (string) ($body['sid'] ?? ''); if (!preg_match('/^[a-f0-9]{10}$/', $sid)) fail('No such suggestion.', 404);
    if ($action === 'sgreject') {
        $why = clean($body['why'] ?? '', 160);
        return sgLocked(function () use ($sid, $why, $ME) {
            $S = sgRead(); $it = $S['items'][$sid] ?? null; if (!$it) fail('No such suggestion.', 404);
            if ($it['state'] !== 'new') fail($it['state'] === 'kept' ? 'Already kept.' : 'Already rejected.', 409);
            $now = time(); $S['items'][$sid] = ['state' => 'rejected', 'by' => $ME, 'done' => $now, 'reason' => $why] + $it;
            foreach (sgKeys((string) $it['name'], (string) ($it['site'] ?? '')) as $k) $S['no'][$k] = ['name' => (string) $it['name'], 'why' => $why, 'by' => $ME, 'at' => $now];
            sgSave($S); @file_put_contents(DATA_DIR . '/suggest.log', jline(['at' => $now, 'by' => $ME, 'do' => 'reject', 'sid' => $sid, 'name' => $it['name'], 'why' => $why]), FILE_APPEND | LOCK_EX);
            return ['ok' => true, 'sid' => $sid, 'rejected' => true, 'waiting' => sgPending($S)];
        });
    }
    /* sgkeep: the Local advertisers add for each place it was seen (the desk's lock, then the queue's) */
    return withLock(function () use ($sid, $ME) {
        return sgLocked(function () use ($sid, $ME) {
            $S = sgRead(); $it = $S['items'][$sid] ?? null; if (!$it) fail('No such suggestion.', 404);
            if ($it['state'] !== 'new') fail($it['state'] === 'kept' ? 'Already kept.' : 'Already rejected.', 409);
            $id = ''; $res = null; $made = false;
            foreach ($it['seen'] as $y) {
                $b = $y + ['auto' => 1];
                if ($id !== '') $b['id'] = $id; else $b += ['name' => $it['name'], 'site' => (string) ($it['site'] ?? ''), 'kind' => (string) ($it['kind'] ?? '')];
                try { $r = adSeen($b, $ME, false); } catch (DeskFail $e) { $r = ['ok' => false, 'error' => $e->getMessage()]; }
                if (empty($r['ok'])) { if ($id === '' && ($b['site'] ?? '') !== '') { unset($b['site']); try { $r = adSeen($b, $ME, false); } catch (DeskFail $e) { $r = ['ok' => false, 'error' => $e->getMessage()]; } } }
                if (empty($r['ok'])) { if ($id === '') fail((string) ($r['error'] ?? 'It was not added.'), 409); continue; }
                if ($id === '') { $id = (string) $r['id']; $res = $r; $made = !empty($r['new']); }
            }
            $now = time(); $S['items'][$sid] = ['state' => 'kept', 'by' => $ME, 'done' => $now, 'card' => $id] + $it;
            sgSave($S); @file_put_contents(DATA_DIR . '/suggest.log', jline(['at' => $now, 'by' => $ME, 'do' => 'keep', 'sid' => $sid, 'name' => $it['name'], 'card' => $id, 'new' => $made]), FILE_APPEND | LOCK_EX);
            return ['ok' => true, 'sid' => $sid, 'id' => $id, 'new' => $made, 'name' => (string) ($res['name'] ?? $it['name']), 'waiting' => sgPending($S)];
        });
    });
}
