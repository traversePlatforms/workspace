<?php
/* Peak numbers, the desk side (5 Dec 2026, Matthew: "yes build peak numbers first"). The figures the Sunday weekly report counts, live in a
 * page on the Peak app's home screen (numbers/). The cloud machine computes them nightly from its read-only store and sends a JSON summary
 * (matthew/clients/peak-pickleball/tools/numbers-export.mjs -> php desk.php numbersimport): aggregates only, each source with its own
 * "as of" day. The Sponsors section is counted here, live, from the desk itself (counts only, never a company or a person).
 *
 * Who sees it: admins, plus anyone given the app (php desk.php setapps "Name" numbers,...); everyone else gets 403 and no tile.
 * The data: its own folder outside the web root, peak-numbers-data/ beside peak-desk-data/ (mode 0700), numbers.json (0600), replaced
 * whole by each import. An import that carries anything like an email address or a phone number, or a field that would hold a name or
 * words, is refused whole. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const NUMBERS_ACTIONS = ['numbers'];
function numbersDir(): string {
    static $d = null; if ($d !== null) return $d;
    $env = (string) getenv('PEAK_NUMBERS_DATA');
    if ($env !== '') $d = $env;
    elseif (getenv('DESK_DATA')) $d = rtrim((string) getenv('DESK_DATA'), '/') . '/numbers';
    else { $srv = dirname(__DIR__, 3); $d = is_dir($srv . '/peak-desk-data') || !defined('DATA_DIR') ? $srv . '/peak-numbers-data' : DATA_DIR . '/numbers'; }
    if (!is_dir($d)) { @mkdir($d, 0700, true); @chmod($d, 0700); }
    return $d;
}
function numbersOk(string $me, string $role): bool { return $role === 'admin' || in_array('numbers', appsOf($me), true); }

/* the import: checked, cleaned (known shapes only: names of fields, short strings, numbers, true/false, null), then kept whole */
function numbersClean($v, int $depth = 0) {
    if ($depth > 7) throw new RuntimeException('Too deep.');
    if (is_array($v)) {
        $o = [];
        foreach ($v as $k => $x) {
            if (is_string($k)) {
                if (!preg_match('/^[A-Za-z][A-Za-z0-9_]{0,39}$/', $k)) throw new RuntimeException('A field name it does not know.');
                if (preg_match('/name|email|phone|address|subject|text|review|contact|person|who|by$/i', $k)) throw new RuntimeException("A field that could carry personal details ($k).");
            }
            $o[$k] = numbersClean($x, $depth + 1);
        }
        return $o;
    }
    if (is_string($v)) {
        if (strlen($v) > 700) throw new RuntimeException('A text too long.');
        if (preg_match('/@|\b\d{3}[\s.)-]*\d{3}[\s.-]?\d{4}\b/', $v)) throw new RuntimeException('Something that looks like an email address or a phone number.');
        return $v;
    }
    if (is_int($v) || is_float($v) || is_bool($v) || $v === null) return is_float($v) && !is_finite($v) ? null : $v;
    throw new RuntimeException('A value it does not know.');
}
function numbersImport(array $p, bool $dry = false): array {
    if (($p['v'] ?? null) !== 1 || !is_array($p['sections'] ?? null) || !is_array($p['sources'] ?? null)) throw new RuntimeException('Not a Peak numbers summary.');
    $c = numbersClean($p);
    $rows = 0; foreach ($c['sections'] as $s) $rows += is_array($s['rows'] ?? null) ? count($s['rows']) : 0;
    $js = json_encode($c, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    if (strlen($js) > 2000000) throw new RuntimeException('Too big.');
    $n = ['sections' => count($c['sections']), 'rows' => $rows, 'bytes' => strlen($js)];
    if ($dry) return $n + ['dry' => true];
    $f = numbersDir() . '/numbers.json'; $t = $f . '.tmp';
    if (file_put_contents($t, $js) === false) throw new RuntimeException('Not saved.');
    @chmod($t, 0600); if (!rename($t, $f)) throw new RuntimeException('Not saved.');
    return $n;
}

/* Sponsors, live from the desk: the last 12 rolling weeks to today (Colorado time), counts only. Same rules as the desk's own counts():
   calls with voicemails, companies emailed once each, texts; companies toured, sent a proposal and signed once each, removed companies
   (and proposals that were all removed) left out; Local advertisers the viewer can't see left out. Plus the companies at each stage now. */
function numbersSponsors(): array {
    sync('sponsor'); $db = db(); $today = date('Y-m-d'); $W = [];
    for ($i = 11; $i >= 0; $i--) { $to = date('Y-m-d', strtotime("$today -" . (7 * $i) . ' days')); $W[] = ['from' => date('Y-m-d', strtotime("$to -6 days")), 'to' => $to]; }
    $d30 = ['from' => date('Y-m-d', strtotime("$today -29 days")), 'to' => $today];
    $H = array_map('strval', array_keys($GLOBALS['DESK_ADS_HIDE'] ?? [])); $hx = $H ? ' AND a.id NOT IN (' . implode(',', array_fill(0, count($H), '?')) . ')' : '';
    $offDeal = [];
    if (function_exists('dlAll')) { $dk = []; foreach (dlAll() as $D) { $cid = (string) ($D['id'] ?? ''); if ($cid === '') continue; $dk[$cid] = ($dk[$cid] ?? true) && !empty($D['off']); } $offDeal = array_keys(array_filter($dk)); }
    $first = (int) $db->query("SELECT MIN(at) FROM act WHERE world = 'sponsor'")->fetchColumn();
    $firstDay = $first ? date('Y-m-d', $first) : '';
    $count = function (array $w, string $sql) use ($db, $H, $hx, $firstDay) {
        if ($firstDay === '' || $w['to'] < $firstDay) return null;
        $q = $db->prepare($sql . $hx); $q->execute(array_merge([strtotime($w['from'] . ' 00:00'), strtotime($w['to'] . ' 23:59:59')], $H)); return (int) $q->fetchColumn();
    };
    $base = "FROM act a LEFT JOIN company c ON c.world = a.world AND c.id = a.id WHERE a.world = 'sponsor' AND a.at >= ? AND a.at <= ?";
    $live = " AND COALESCE(c.off, 0) = 0";
    $off = $offDeal ? ' AND a.id NOT IN (' . implode(',', array_map(fn($x) => $db->quote((string) $x), $offDeal)) . ')' : '';
    $M = [
        ['spCalls', 'Calls made (voicemails included)', "SELECT COUNT(*) $base AND a.kind IN ('call', 'voicemail')"],
        ['spEmailed', 'Companies emailed', "SELECT COUNT(DISTINCT a.id) $base AND a.kind = 'email'"],
        ['spTexts', 'Texts sent', "SELECT COUNT(*) $base AND a.kind = 'text'"],
        ['spTours', 'Companies toured', "SELECT COUNT(DISTINCT a.id) $base AND a.kind = 'tour'$live"],
        ['spProposals', 'Companies sent a proposal', "SELECT COUNT(DISTINCT a.id) $base AND a.kind = 'proposal'$live$off"],
        ['spSigned', 'Companies signed', "SELECT COUNT(DISTINCT a.id) $base AND a.kind = 'signed'$live"],
    ];
    $rows = [];
    foreach ($M as [$k, $l, $sql]) $rows[] = ['key' => $k, 'label' => $l, 'unit' => 'n', 'better' => 'up', 'kind' => 'count', 'w' => array_map(fn($w) => $count($w, $sql), $W), 'last30' => $count($d30, $sql)];
    /* the companies at each stage now (removed ones and hidden ones left out) */
    $q = $db->prepare("SELECT stage, COUNT(*) n FROM company WHERE world = 'sponsor' AND off = 0" . ($H ? ' AND id NOT IN (' . implode(',', array_fill(0, count($H), '?')) . ')' : '') . ' GROUP BY stage');
    $q->execute($H); $by = []; foreach ($q as $r) $by[(string) $r['stage']] = (int) $r['n'];
    $stages = []; foreach (SP_STAGES as $k => $lab) $stages[] = ['key' => $k, 'label' => $lab, 'n' => $by[$k] ?? 0];
    return ['id' => 'sponsors', 'title' => 'Sponsors', 'source' => 'desk', 'asOf' => $today, 'live' => true, 'weeks' => $W, 'last30' => $d30, 'rows' => $rows, 'stages' => $stages];
}

function numbersAction(string $action, bool $isPost, string $ME, string $ROLE): array {
    if (!numbersOk($ME, $ROLE)) fail('Peak numbers aren’t part of this account.', 403);
    if ($isPost) fail('GET only.', 405);
    $f = numbersDir() . '/numbers.json'; $N = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
    $sp = null; try { $sp = numbersSponsors(); } catch (Throwable $e) { error_log('peak numbers sponsors: ' . $e->getMessage()); }
    return ['ok' => true, 'numbers' => is_array($N) ? $N : null, 'sponsors' => $sp, 'now' => date('Y-m-d H:i')];
}
