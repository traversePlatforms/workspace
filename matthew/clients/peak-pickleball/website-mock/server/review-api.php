<?php
declare(strict_types=1);
/* Peak website mock: review marks API (15 Dec 2026). Required by gate.php (index.php) for a signed-in session only; lives beside config.php
 * in ~/www/traverseplatforms.com/peak-site-mock-private/review-api.php (0600), never in public_html.
 *
 * In scope from the gate: $P, $D (data dir), $who ('matthew' | 'cammie'), $PEOPLE, $rvToken (this sign-in's API token), $method.
 * Store: data/review.json (0600, written whole with pmPut under data/review.lock):
 *   { v, rev, marks: [mark...], done: { page: { who: unix } } }
 *   mark = { id, page, n, type, author, created, updated, edited?, status, note, color?, replacement?, action?, quote?, path?, fx?, fy?, snippet?,
 *            scope?, prop?, hex?, colors?, replies: [ { id, author, at, text } ] }
 * Authorship is the session's $who, never anything the browser sends. Text is stored as plain text; the page shows it with textContent.
 *
 *   GET  ?review-api=1[&since=<rev>]        everything (or {same:true} when nothing changed since rev)
 *   POST ?review-api=1  JSON {op, ...}      create | update | delete | status | reply | unreply | done
 *   GET  ?review-export=md                  Matthew only: all marks as Markdown, grouped by page
 * POSTs need Content-Type application/json, the X-Review-Token header, and (when the browser sends one) a same-origin Origin. */

const RV_TYPES = ['highlight', 'strike', 'replace', 'pin', 'element', 'palette', 'note'];
const RV_TEXT_TYPES = ['highlight', 'strike', 'replace'];
const RV_COLORS = ['yellow', 'green', 'pink', 'blue'];
const RV_ACTIONS = ['remove', 'image', 'move', 'other'];
const RV_STATUS = ['open', 'done', 'wont'];
const RV_ROLES = ['', '--cyan', '--navy', '--black', '--dgray', '--mgray', '--lgray', '--tint', '--white'];
const RV_PROPS = ['background', 'text', 'border'];
const RV_MAX_MARKS = 4000;
const RV_MAX_REPLIES = 200;
const RV_MAX_BODY = 65536;
const RV_LABEL = ['highlight' => 'Highlight', 'strike' => 'Cross out (remove)', 'replace' => 'Suggested wording', 'pin' => 'Pinned note',
    'element' => 'Request on a part of the page', 'palette' => 'Colour suggestion', 'note' => 'Page note'];
const RV_ACTION_LABEL = ['remove' => 'Remove this', 'image' => 'Change this image', 'move' => 'Move this', 'other' => 'Request'];
const RV_NAMES = ['index' => 'Home', 'free-class' => 'Free class', 'memberships' => 'Memberships', 'play' => 'Play', 'leagues' => 'Leagues & tournaments',
    'coaches' => 'Lessons & coaches', 'book' => 'Book', 'events' => 'Events', 'sponsors' => 'Partner with Peak', 'beyond' => 'Beyond the Court',
    'visit' => 'Visit', 'faq' => 'FAQ', 'coming-soon' => 'Coming soon pages'];
const RV_STATUS_LABEL = ['open' => 'open', 'done' => 'done', 'wont' => "won't do"];

function rvOut(int $code, array $j): void {
    http_response_code($code); header('Content-Type: application/json; charset=utf-8');
    echo json_encode($j, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); exit;
}
/** plain text: valid UTF-8, no control characters (newlines and tabs kept when $multi), trimmed, at most $max characters */
function rvStr($v, int $max, bool $multi = false): string {
    if (!is_string($v) || !preg_match('//u', $v)) return '';
    $v = str_replace("\r\n", "\n", $v);
    $v = (string) preg_replace($multi ? '/[\x00-\x08\x0B-\x1F\x7F\x{2028}\x{2029}]/u' : '/[\x00-\x1F\x7F\x{2028}\x{2029}]/u', $multi ? '' : ' ', $v);
    $v = trim($v);
    return mb_strlen($v) > $max ? mb_substr($v, 0, $max) : $v;
}
function rvHex($v): string { return is_string($v) && preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? strtoupper($v) : ''; }
function rvNum($v): float { return is_numeric($v) ? max(0.0, min(1.0, (float) $v)) : 0.5; }
function rvPage($v): string { return is_string($v) && preg_match('/^[a-z0-9-]{1,60}\.html(\?p=[a-z0-9-]{1,40})?$/', $v) ? $v : ''; }
function rvId(): string { return bin2hex(random_bytes(6)); }

function rvLoad(string $D): array {
    $j = pmJson("$D/review.json");
    return ['v' => 1, 'rev' => (int) ($j['rev'] ?? 0), 'marks' => array_values((array) ($j['marks'] ?? [])), 'done' => (array) ($j['done'] ?? [])];
}
/** run $fn(&$store) under the lock and save; $fn returns the response */
function rvWrite(string $D, callable $fn): array {
    $fp = fopen("$D/review.lock", 'c'); if (!$fp) rvOut(500, ['error' => 'Could not save. Try again.']);
    flock($fp, LOCK_EX);
    $st = rvLoad($D); $res = $fn($st);
    $st['rev']++; $s = json_encode($st, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    if ($s === false || strlen($s) > 8 * 1048576) { flock($fp, LOCK_UN); fclose($fp); rvOut(413, ['error' => 'The review store is full.']); }
    pmPut("$D/review.json", $s);
    flock($fp, LOCK_UN); fclose($fp);
    @chmod("$D/review.lock", 0600);
    return $res + ['rev' => $st['rev']];
}
function rvFind(array $st, string $id): int {
    foreach ($st['marks'] as $i => $m) if (($m['id'] ?? '') === $id) return $i;
    return -1;
}
/** the page list, in the site's own order, with each page's <title> */
function rvPages(string $P): array {
    $order = ['index', 'free-class', 'memberships', 'play', 'leagues', 'coaches', 'book', 'events', 'sponsors', 'beyond', 'visit', 'faq', 'coming-soon'];
    $root = realpath("$P/site"); $out = [];
    $files = $root ? array_map('basename', glob("$root/*.html") ?: []) : [];
    usort($files, function ($a, $b) use ($order) {
        $ia = array_search(basename($a, '.html'), $order, true); $ib = array_search(basename($b, '.html'), $order, true);
        return [$ia === false ? 99 : $ia, $a] <=> [$ib === false ? 99 : $ib, $b];
    });
    foreach ($files as $f) {
        $h = (string) @file_get_contents("$root/$f", false, null, 0, 4096);
        $t = preg_match('/<title>([^<]*)<\/title>/i', $h, $m) ? html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5) : $f;
        $out[] = ['page' => $f, 'title' => RV_NAMES[basename($f, '.html')] ?? trim((string) preg_replace('/\s*\|.*$/', '', $t))];
    }
    return $out;
}
/** the mark's fields from the browser, checked; $old = the stored mark when editing (type and anchor can't change) */
function rvClean(array $in, ?array $old): array {
    $type = $old['type'] ?? (string) ($in['type'] ?? '');
    if (!in_array($type, RV_TYPES, true)) rvOut(400, ['error' => 'Unknown kind of mark.']);
    $m = ['type' => $type, 'note' => rvStr($in['note'] ?? '', 4000, true)];
    if ($type === 'highlight') $m['color'] = in_array($in['color'] ?? '', RV_COLORS, true) ? $in['color'] : 'yellow';
    if ($type === 'replace') { $m['replacement'] = rvStr($in['replacement'] ?? '', 2000, true); if ($m['replacement'] === '') rvOut(400, ['error' => 'Type the new wording.']); }
    if ($type === 'element') $m['action'] = in_array($in['action'] ?? '', RV_ACTIONS, true) ? $in['action'] : 'other';
    if ($type === 'palette') {
        $scope = $old['scope'] ?? (($in['scope'] ?? '') === 'element' ? 'element' : 'site');
        $m['scope'] = $scope; $m['name'] = rvStr($in['name'] ?? '', 80);
        if ($scope === 'element') {
            $m['prop'] = in_array($in['prop'] ?? '', RV_PROPS, true) ? $in['prop'] : 'background';
            $m['hex'] = rvHex($in['hex'] ?? ''); if ($m['hex'] === '') rvOut(400, ['error' => 'Pick a colour.']);
        } else {
            $cs = [];
            foreach (array_slice((array) ($in['colors'] ?? []), 0, 16) as $c) {
                if (!is_array($c) || ($h = rvHex($c['hex'] ?? '')) === '') continue;
                $cs[] = ['name' => rvStr($c['name'] ?? '', 40), 'hex' => $h, 'role' => in_array($c['role'] ?? '', RV_ROLES, true) ? $c['role'] : '',
                    'was' => rvHex($c['was'] ?? '')];
            }
            if (!$cs) rvOut(400, ['error' => 'Add at least one colour.']);
            $m['colors'] = $cs;
        }
    }
    if (in_array($type, ['note', 'pin'], true) && $m['note'] === '') rvOut(400, ['error' => 'Type a note.']);
    if ($type === 'element' && $m['action'] === 'other' && $m['note'] === '') rvOut(400, ['error' => 'Say what you would like changed.']);
    if ($old !== null) return $m;
    // anchor (set once, at creation)
    if (in_array($type, RV_TEXT_TYPES, true)) {
        $q = (array) ($in['quote'] ?? []);
        $m['quote'] = ['exact' => rvStr($q['exact'] ?? '', 1000), 'prefix' => rvStr($q['prefix'] ?? '', 64), 'suffix' => rvStr($q['suffix'] ?? '', 64)];
        if ($m['quote']['exact'] === '') rvOut(400, ['error' => 'Select some text first.']);
    }
    if ($type !== 'note' && !($type === 'palette' && ($m['scope'] ?? '') === 'site')) {
        $m['path'] = rvStr($in['path'] ?? '', 600);
        if ($m['path'] === '' && !in_array($type, RV_TEXT_TYPES, true)) rvOut(400, ['error' => 'Pick a part of the page first.']);
        $m['snippet'] = rvStr($in['snippet'] ?? '', 160);
    }
    if ($type === 'pin') { $m['fx'] = rvNum($in['fx'] ?? 0.5); $m['fy'] = rvNum($in['fy'] ?? 0.5); }
    return $m;
}

/* ---- Markdown export (Matthew only) ---- */
if (isset($_GET['review-export'])) {
    if ($who !== 'matthew') { http_response_code(403); header('Content-Type: text/plain'); exit('Only Matthew can export.'); }
    $st = rvLoad($D); $pages = rvPages($P); $tz = new DateTimeZone('America/Denver');
    $t = fn(int $u) => (new DateTime('@' . $u))->setTimezone($tz)->format('j M Y g:i a');
    $nm = fn(string $w) => $PEOPLE[$w][0] ?? $w;
    $one = fn(string $s) => str_replace("\n", "\n  > ", $s);
    $titles = []; foreach ($pages as $p) $titles[$p['page']] = $p['title'];
    $by = []; foreach ($st['marks'] as $m) $by[(string) $m['page']][] = $m;
    $keys = array_keys($by);
    $pos = array_flip(array_column($pages, 'page'));
    usort($keys, fn($a, $b) => [$pos[preg_replace('/\?.*$/', '', $a)] ?? 99, $a] <=> [$pos[preg_replace('/\?.*$/', '', $b)] ?? 99, $b]);
    $o = "# Peak website mock: review marks\n\nExported " . $t(time()) . " (Mountain). " . count($st['marks']) . " marks. Status: open / done / won't do.\n\n";
    $o .= "## Pages done\n\n| Page | Open marks | " . implode(' | ', array_map(fn($p) => $p[0], $PEOPLE)) . " |\n|---|---|" . str_repeat('---|', count($PEOPLE)) . "\n";
    foreach ($pages as $p) {
        $open = count(array_filter($st['marks'], fn($m) => preg_replace('/\?.*$/', '', (string) $m['page']) === $p['page'] && ($m['status'] ?? 'open') === 'open'));
        $o .= '| ' . str_replace('|', '/', $p['title']) . " (`{$p['page']}`) | $open | " . implode(' | ', array_map(fn($w) => isset($st['done'][$p['page']][$w]) ? 'done ' . $t((int) $st['done'][$p['page']][$w]) : '', array_keys($PEOPLE))) . " |\n";
    }
    foreach ($keys as $k) {
        $base = preg_replace('/\?.*$/', '', $k);
        $o .= "\n## " . ($titles[$base] ?? $k) . " (`$k`)\n";
        $ms = $by[$k]; usort($ms, fn($a, $b) => ((int) $a['n']) <=> ((int) $b['n']));
        foreach ($ms as $m) {
            $o .= "\n### #{$m['n']} " . (RV_LABEL[$m['type']] ?? $m['type']) . ' (' . (RV_STATUS_LABEL[$m['status'] ?? 'open'] ?? 'open') . ")\n\n";
            $o .= '- By ' . $nm((string) $m['author']) . ', ' . $t((int) $m['created']) . "\n";
            if (isset($m['quote'])) $o .= '- Text: "' . $m['quote']['exact'] . "\"\n";
            if ($m['type'] === 'highlight') $o .= "- Colour: {$m['color']}\n";
            if ($m['type'] === 'strike') $o .= "- Asks: remove this text\n";
            if ($m['type'] === 'replace') $o .= '- Replace with: "' . $one((string) $m['replacement']) . "\"\n";
            if ($m['type'] === 'element') $o .= '- Asks: ' . (RV_ACTION_LABEL[$m['action']] ?? 'Request') . "\n";
            if (!empty($m['path'])) $o .= '- Where: `' . $m['path'] . '`' . (!empty($m['snippet']) ? ' ("' . $m['snippet'] . '")' : '') . "\n";
            if ($m['type'] === 'palette') {
                if (($m['scope'] ?? '') === 'element') $o .= "- Make its " . ($m['prop'] === 'text' ? 'text colour' : $m['prop']) . " {$m['hex']}\n";
                else {
                    $o .= '- Site palette' . (($m['name'] ?? '') !== '' ? ' "' . $m['name'] . '"' : '') . ":\n";
                    foreach ($m['colors'] as $c) $o .= "  - " . ($c['name'] !== '' ? $c['name'] : 'Colour') . ($c['role'] !== '' ? " (`{$c['role']}`)" : '') . ": {$c['hex']}"
                        . ($c['was'] !== '' && $c['was'] !== $c['hex'] ? " (was {$c['was']})" : ($c['was'] !== '' ? ' (unchanged)' : '')) . "\n";
                }
            }
            if (($m['note'] ?? '') !== '') $o .= '- Note: ' . $one((string) $m['note']) . "\n";
            foreach ((array) ($m['replies'] ?? []) as $r) $o .= '- Reply from ' . $nm((string) $r['author']) . ' (' . $t((int) $r['at']) . '): ' . $one((string) $r['text']) . "\n";
        }
    }
    header('Content-Type: text/markdown; charset=utf-8');
    header('Content-Disposition: attachment; filename="peak-mock-review-' . date('Y-m-d') . '.md"');
    echo $o; exit;
}

/* ---- API ---- */
if ($method === 'GET') {
    $st = rvLoad($D);
    if (isset($_GET['since']) && (int) $_GET['since'] === $st['rev']) rvOut(200, ['same' => true, 'rev' => $st['rev']]);
    $people = []; foreach ($PEOPLE as $w => [$n, $r]) $people[] = ['id' => $w, 'name' => $n, 'role' => $r];
    rvOut(200, ['me' => ['id' => $who, 'name' => $PEOPLE[$who][0], 'role' => $PEOPLE[$who][1]], 'people' => $people, 'rev' => $st['rev'],
        'marks' => $st['marks'], 'done' => (object) $st['done'], 'pages' => rvPages($P)]);
}
if ($method !== 'POST') rvOut(405, ['error' => 'Method not allowed.']);

// same-origin only: the token from the page, JSON only, and the Origin (when sent) must be this host
$origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
if ($origin !== '' && strcasecmp((string) parse_url($origin, PHP_URL_HOST), (string) preg_replace('/:\d+$/', '', (string) ($_SERVER['HTTP_HOST'] ?? ''))) !== 0) rvOut(403, ['error' => 'Wrong origin.']);
if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin') rvOut(403, ['error' => 'Wrong origin.']);
if (!hash_equals($rvToken, (string) ($_SERVER['HTTP_X_REVIEW_TOKEN'] ?? ''))) rvOut(403, ['error' => 'This page is out of date. Reload it and try again.']);
if (stripos((string) ($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') !== 0) rvOut(415, ['error' => 'JSON only.']);
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > RV_MAX_BODY) rvOut(413, ['error' => 'That is too long.']);
$raw = (string) file_get_contents('php://input', false, null, 0, RV_MAX_BODY + 1);
if (strlen($raw) > RV_MAX_BODY) rvOut(413, ['error' => 'That is too long.']);
$in = json_decode($raw, true);
if (!is_array($in)) rvOut(400, ['error' => 'Bad request.']);
$op = (string) ($in['op'] ?? '');
$owner = ($PEOPLE[$who][1] ?? '') === 'owner';
$now = time();

switch ($op) {
    case 'create':
        $page = rvPage($in['page'] ?? ''); if ($page === '') rvOut(400, ['error' => 'Unknown page.']);
        $m = rvClean((array) ($in['mark'] ?? []), null);
        $res = rvWrite($D, function (array &$st) use ($m, $page, $who, $now) {
            if (count($st['marks']) >= RV_MAX_MARKS) rvOut(413, ['error' => 'The review store is full.']);
            $n = 0; foreach ($st['marks'] as $x) if (($x['page'] ?? '') === $page) $n = max($n, (int) $x['n']);
            $mark = ['id' => rvId(), 'page' => $page, 'n' => $n + 1] + $m + ['author' => $who, 'created' => $now, 'updated' => $now, 'status' => 'open', 'replies' => []];
            $st['marks'][] = $mark;
            return ['mark' => $mark];
        });
        rvOut(200, $res);
    case 'update': case 'delete': case 'status': case 'reply': case 'unreply':
        $id = (string) ($in['id'] ?? '');
        $res = rvWrite($D, function (array &$st) use ($op, $id, $in, $who, $owner, $now) {
            $i = rvFind($st, $id); if ($i < 0) rvOut(404, ['error' => 'That mark is gone (deleted?). Reload to see the latest.']);
            $m = &$st['marks'][$i]; $mine = ($m['author'] ?? '') === $who;
            if ($op === 'update') {
                if (!$mine) rvOut(403, ['error' => 'Only the person who made a mark can edit it.']);
                $m = array_merge($m, rvClean((array) ($in['mark'] ?? []), $m), ['updated' => $now, 'edited' => $now]);
            } elseif ($op === 'delete') {
                if (!$mine) rvOut(403, ['error' => 'Only the person who made a mark can delete it.']);
                array_splice($st['marks'], $i, 1); return ['deleted' => $id];
            } elseif ($op === 'status') {
                if (!$mine && !$owner) rvOut(403, ['error' => 'Only Matthew or the person who made it can change its status.']);
                $s = (string) ($in['status'] ?? ''); if (!in_array($s, RV_STATUS, true)) rvOut(400, ['error' => 'Unknown status.']);
                $m['status'] = $s; $m['updated'] = $now;
            } elseif ($op === 'reply') {
                $t = rvStr($in['text'] ?? '', 4000, true); if ($t === '') rvOut(400, ['error' => 'Type a reply.']);
                if (count((array) $m['replies']) >= RV_MAX_REPLIES) rvOut(413, ['error' => 'This thread is full.']);
                $m['replies'][] = ['id' => rvId(), 'author' => $who, 'at' => $now, 'text' => $t]; $m['updated'] = $now;
            } else {
                $rid = (string) ($in['reply'] ?? ''); $k = -1;
                foreach ((array) $m['replies'] as $j => $r) if (($r['id'] ?? '') === $rid) $k = $j;
                if ($k < 0) rvOut(404, ['error' => 'That reply is gone.']);
                if (($m['replies'][$k]['author'] ?? '') !== $who) rvOut(403, ['error' => 'Only the person who wrote a reply can delete it.']);
                array_splice($m['replies'], $k, 1);
            }
            return ['mark' => $m];
        });
        rvOut(200, $res);
    case 'done':
        $page = rvPage($in['page'] ?? ''); if ($page === '') rvOut(400, ['error' => 'Unknown page.']);
        $page = (string) preg_replace('/\?.*$/', '', $page);
        $on = !empty($in['done']);
        $res = rvWrite($D, function (array &$st) use ($page, $on, $who, $now) {
            if ($on) $st['done'][$page][$who] = $now; else { unset($st['done'][$page][$who]); if (empty($st['done'][$page])) unset($st['done'][$page]); }
            return ['done' => (object) $st['done']];
        });
        rvOut(200, $res);
}
rvOut(400, ['error' => 'Unknown request.']);
