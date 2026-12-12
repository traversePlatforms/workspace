<?php
/* Websites (2026-12-09, Matthew: Claire's "Website needs work" box). Claire ticks "Website needs work" on a Suggested find's Keep form or Reject form,
 * or on a company card. The company is kept in its own list, "Websites", for Matthew's OWN website-fixing and landing-page outreach: it is NOT
 * Peak business. Visible only to Matthew and Claire (and the Claude Check account, which looks only, for tests); nobody else gets the list, its
 * count or the box. Kept + ticked: the card goes on the desk as always (Hot leads, Local advertisers) and is also listed here with its card link.
 * Rejected + ticked: the suggestion is rejected as always (never in Hot leads, never suggested again) but the company is still saved here, a
 * record that exists only in this list: name, website guess, where it was seen, who ticked it and when.
 * AUTOMATED EMAILS (later): the "mail" field on each record is the reserved spot. Nothing here sends anything, and nothing may until Matthew
 * approves the wording; they would go from M.Sharpe@TraversePlatforms.com. Data: websites.json in DATA_DIR (0600 like the rest), own lock.
 * 12 Dec 2026 (Matthew: "all the email people that claire writes down as having a bad email move them over to my traverse prospects section and
 * out of the peak desk. So make a new section for website leads"): the Websites list is gone from the Peak desk's page. The tick stays (Keep,
 * Reject, a card's switch) and now HANDS the company to the Traverse Prospect Desk's "Website leads" (Matthew's own website service, a different
 * company): webHand() appends one line to traverse-prospects-data/handoff/peak-website-leads.jsonl beside this desk's data on the same server
 * (TRAVERSE_HANDOFF points the tests elsewhere). The line carries only what the card or the find already has: the name, site, the company's
 * phone, general email, address and social pages, its kind, up to 3 people on the card (never one marked Don't contact), where it was seen,
 * Claire's note, who ticked it and when. Unticking (or Undo) appends a "drop" line. The Peak desk never reads the Traverse desk's data, and
 * the Traverse desk never writes here. websites.json stays as this desk's own record of what was handed over (the tick, Undo and Claire's
 * fixes read it); weblist still answers for Matthew and Claire, the page no longer shows it. Nothing is emailed. */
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
/* ---- the hand-off to the Traverse Prospect Desk's Website leads (12 Dec 2026) ---- */
function webHandFile(): string {
    $d = (string) (getenv('TRAVERSE_HANDOFF') ?: dirname(DATA_DIR) . '/traverse-prospects-data/handoff');
    return rtrim($d, '/') . '/peak-website-leads.jsonl';
}
/** what the card already has about the company (never more): phone, general email, address, social pages, kind, up to 3 people (not Don't contact) */
function webFacts(string $card): array {
    if ($card === '' || !function_exists('recsAll')) return [];
    $R = recsAll('sponsor')[$card] ?? null; if (!is_array($R)) return [];
    $o = [];
    foreach (['phone' => 40, 'email' => 120, 'addr' => 200, 'kind' => 80, 'town' => 60] as $f => $n) if (is_scalar($R[$f] ?? null) && trim((string) $R[$f]) !== '') $o[$f] = clean($R[$f], $n);
    $soc = []; foreach (array_merge((array) ($R['socials'] ?? []), (array) ($R['social'] ?? [])) as $u) if (is_string($u) && preg_match('#^https?://\S+$#i', trim($u)) && count($soc) < 6) $soc[] = clean($u, 300);
    if ($soc) $o['socials'] = array_values(array_unique($soc));
    $ppl = [];
    foreach (array_merge((array) ($R['contacts'] ?? []), (array) ($R['added'] ?? [])) as $c) {
        if (!is_array($c) || !empty($c['dnc']) || count($ppl) >= 3) continue;
        $p = array_filter(['name' => clean($c['name'] ?? '', 80), 'role' => clean($c['role'] ?? ($c['pos'] ?? ''), 80), 'phone' => clean($c['phone'] ?? '', 40), 'email' => clean($c['email'] ?? '', 120)], fn($v) => $v !== '');
        if ($p) $ppl[] = $p;
    }
    if ($ppl) $o['people'] = $ppl;
    return $o;
}
/** one line to the Traverse desk: do put (the company, as listed now) or drop (unticked); false when the Traverse data folder is not there */
function webHand(string $do, array $e): bool {
    $f = webHandFile(); $dir = dirname($f);
    if (!is_dir($dir)) { if (!is_dir(dirname($dir)) || !@mkdir($dir, 0700)) return false; }
    $card = (string) ($e['card'] ?? '');
    $row = ['v' => 1, 'from' => 'peak', 'do' => $do === 'drop' ? 'drop' : 'put', 'at' => time(), 'nk' => normName((string) ($e['name'] ?? '')), 'name' => clean($e['name'] ?? '', 120)];
    if ($row['do'] === 'put') {
        $row += ['site' => clean($e['site'] ?? '', 200), 'note' => clean($e['note'] ?? '', 1000), 'by' => clean($e['by'] ?? '', 60), 'marked' => (int) ($e['at'] ?? time()),
                 'state' => (string) ($e['state'] ?? ''), 'card' => $card, 'seen' => array_values((array) ($e['seen'] ?? []))] + webFacts($card);
    } else $row['by'] = clean($e['by'] ?? '', 60);
    if ($row['nk'] === '') return false;
    return @file_put_contents($f, jline($row), FILE_APPEND | LOCK_EX) !== false;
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
        webHand('put', $W['items'][$k]);   /* 12 Dec: to the Traverse desk's Website leads */
    });
}
function webDrop(string $card, string $name = '', string $by = ''): bool {
    return webLocked(function () use ($card, $name, $by) {
        $W = webRead(); $k = webKey($card, $name); if (!isset($W['items'][$k])) return false;
        $gone = $W['items'][$k]; unset($W['items'][$k]);
        $ok = jwrite('websites.json', $W); if ($ok) webHand('drop', array_merge($gone, ['by' => $by]));
        return $ok;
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
function webDropKey(string $k, string $by = ''): bool { return webLocked(function () use ($k, $by) { $W = webRead(); if (!isset($W['items'][$k])) return false; $gone = $W['items'][$k]; unset($W['items'][$k]); $ok = jwrite('websites.json', $W); if ($ok) webHand('drop', array_merge($gone, ['by' => $by])); return $ok; }); }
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
    else webDrop($id, '', $ME);
    @file_put_contents(DATA_DIR . '/suggest.log', jline(['at' => $now, 'by' => $ME, 'do' => $on ? 'website-on' : 'website-off', 'card' => $id, 'name' => $R['name']]), FILE_APPEND | LOCK_EX);
    return ['ok' => true, 'id' => $id, 'on' => $on, 'n' => count(webRead()['items'])];
}
