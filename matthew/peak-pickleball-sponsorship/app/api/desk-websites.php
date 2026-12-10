<?php
/* Websites (2026-12-09, Matthew: Claire's "Website needs work" box). Claire ticks "Website needs work" on a Suggested find's Keep form or Reject form,
 * or on a company card. The company is kept in its own list, "Websites", for Matthew's OWN website-fixing and landing-page outreach: it is NOT
 * Peak business. Visible only to Matthew and Claire (and the Claude Check account, which looks only, for tests); nobody else gets the list, its
 * count or the box. Kept + ticked: the card goes on the desk as always (Hot leads, Local advertisers) and is also listed here with its card link.
 * Rejected + ticked: the suggestion is rejected as always (never in Hot leads, never suggested again) but the company is still saved here, a
 * record that exists only in this list: name, website guess, where it was seen, who ticked it and when.
 * AUTOMATED EMAILS (later): the "mail" field on each record is the reserved spot. Nothing here sends anything, and nothing may until Matthew
 * approves the wording; they would go from M.Sharpe@TraversePlatforms.com. Data: websites.json in DATA_DIR (0600 like the rest), own lock. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const WEB_ACTIONS = ['weblist', 'webtoggle'];
const WEB_LOOK = 'Claude Check';   /* looks only: weblist, never webtoggle */
function webMay(string $me): bool { return (function_exists('inIsTeam') && inIsTeam($me)) || strcasecmp(trim($me), WEB_LOOK) === 0; }
function webRead(): array { $w = jread('websites.json', []); return ['items' => is_array($w['items'] ?? null) ? $w['items'] : []]; }
function webLocked(callable $fn) {
    $fh = fopen(DATA_DIR . '/websites.lock', 'c'); if (!$fh) throw new RuntimeException('No lock file.');
    flock($fh, LOCK_EX); try { return $fn(); } finally { flock($fh, LOCK_UN); fclose($fh); }
}
/** the record's key: its card when it has one, else its normalised name */
function webKey(string $card, string $name): string { return $card !== '' ? 'c:' . $card : 'n:' . normName($name); }
/** adds or updates one company ($r: name, site, by, at, state kept|rejected|card, card, sid, seen, note); a card already listed keeps who first ticked it */
function webPut(array $r): void {
    webLocked(function () use ($r) {
        $W = webRead(); $card = (string) ($r['card'] ?? ''); $k = webKey($card, (string) $r['name']);
        /* a rejected one that later turns up as a card (or the reverse) is the same company: one line, by name too */
        foreach ($W['items'] as $ek => $e) if ($ek !== $k && normName((string) ($e['name'] ?? '')) === normName((string) $r['name']) && normName((string) $r['name']) !== '') { $old = $e; unset($W['items'][$ek]); break; }
        $old = $W['items'][$k] ?? ($old ?? null);
        $seen = []; foreach ((array) ($r['seen'] ?? []) as $y) { if (count($seen) >= 6) break; $seen[] = ['type' => clean($y['type'] ?? '', 20), 'date' => clean($y['date'] ?? '', 10)] + (!empty($y['link']) ? ['link' => clean($y['link'], 300)] : []); }
        $W['items'][$k] = ['name' => clean($r['name'], 120), 'site' => clean($r['site'] ?? '', 200), 'by' => $old['by'] ?? clean($r['by'], 60), 'at' => (int) ($old['at'] ?? $r['at']),
            'state' => $old && $r['state'] === 'card' ? (string) $old['state'] : (string) $r['state'], 'card' => $card, 'sid' => (string) ($r['sid'] ?? ''), 'seen' => $seen ?: ($old['seen'] ?? []), 'note' => clean($r['note'] ?? '', 1000),
            'mail' => $old['mail'] ?? ['state' => 'off', 'why' => 'No automated emails until Matthew approves the wording']];
        if ($W['items'][$k]['site'] === '' && !empty($old['site'])) $W['items'][$k]['site'] = $old['site'];
        if (!jwrite('websites.json', $W)) throw new RuntimeException('Could not save Websites.');
    });
}
function webDrop(string $card, string $name = ''): bool {
    return webLocked(function () use ($card, $name) {
        $W = webRead(); $k = webKey($card, $name); if (!isset($W['items'][$k])) return false;
        unset($W['items'][$k]);
        return jwrite('websites.json', $W);
    });
}
/** 9 Dec .8 (Claire's undo): the record a Suggested decision made (by its sid), or the one for this card or name; null when none */
function webFind(string $sid, string $card, string $name): ?array {
    foreach (webRead()['items'] as $k => $e) {
        if ($sid !== '' && (string) ($e['sid'] ?? '') === $sid) return ['k' => $k] + $e;
        if ($card !== '' && (string) ($e['card'] ?? '') === $card) return ['k' => $k] + $e;
        if ($name !== '' && normName((string) ($e['name'] ?? '')) === normName($name)) return ['k' => $k] + $e;
    }
    return null;
}
function webDropKey(string $k): bool { return webLocked(function () use ($k) { $W = webRead(); if (!isset($W['items'][$k])) return false; unset($W['items'][$k]); return jwrite('websites.json', $W); }); }
/** what the page needs in its data: the count and the cards ticked (Matthew and Claire only) */
function webBase(string $me): ?array {
    if (!webMay($me)) return null; $W = webRead(); $ids = [];
    foreach ($W['items'] as $e) if (!empty($e['card'])) $ids[] = (string) $e['card'];
    return ['n' => count($W['items']), 'ids' => array_values(array_unique($ids)), 'look' => strcasecmp(trim($me), WEB_LOOK) === 0];
}
function webAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (!webMay($ME)) fail('Websites is for Claire and Matthew.', 403);
    if ($action === 'weblist') {
        $W = webRead(); $X = recs('sponsor'); $o = [];
        foreach ($W['items'] as $e) {
            $c = (string) ($e['card'] ?? ''); $live = $c !== '' && !empty($X[$c]) && empty($X[$c]['off']);
            if ($c !== '' && $live && trim((string) ($X[$c]['site'] ?? '')) !== '') $e['site'] = (string) $X[$c]['site'];
            $e['hot'] = $live ? $c : ''; unset($e['mail']['why']); $e['mail'] = ['state' => 'off'];   /* the reserved spot for later automated emails: off */
            $o[] = $e;
        }
        usort($o, fn($a, $b) => (int) $b['at'] <=> (int) $a['at']);
        return ['ok' => true, 'items' => $o, 'n' => count($o)];
    }
    if (!$isPost) fail('POST required', 405);
    if (strcasecmp(trim($ME), WEB_LOOK) === 0) fail('This account only looks.', 403);
    $id = (string) ($body['id'] ?? ''); $on = !empty($body['on']);
    $R = recs('sponsor')[$id] ?? null; if (!$R) fail('No such company.', 404);
    if ($on && !empty($R['off'])) fail('That company was taken off the desk. Bring it back first.', 409);   /* 9 Dec .8: never list a removed card */
    $now = time();
    if ($on) webPut(['name' => (string) $R['name'], 'site' => (string) ($R['site'] ?? ''), 'by' => $ME, 'at' => $now, 'state' => 'card', 'card' => $id]);
    else webDrop($id);
    @file_put_contents(DATA_DIR . '/suggest.log', jline(['at' => $now, 'by' => $ME, 'do' => $on ? 'website-on' : 'website-off', 'card' => $id, 'name' => $R['name']]), FILE_APPEND | LOCK_EX);
    return ['ok' => true, 'id' => $id, 'on' => $on, 'n' => count(webRead()['items'])];
}
