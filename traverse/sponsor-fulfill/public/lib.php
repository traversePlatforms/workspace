<?php
/* Sponsor fulfillment (28 Dec 2026, Matthew: a separate Traverse tile, one bubble per company, Peak Pickleball first; "fulfill what we can on
 * our end that can be automated", and email tasks with a Mark done link for the rest). Matthew's own tool: nobody else signs in.
 *
 *   public_html/fulfill-7ac602/   this folder: the page (index.html, app.js, app.css), the API (api.php), the Mark done page (done.php, no
 *                                 sign-in: a signed link), the QR counter (q.php) and the hourly run (run.php, command line only)
 *   fulfill-data/                 beside public_html (0700): state.json (packages, assignees, each sponsor's checklist, drafts, QR), key
 *                                 (signs the Mark done links), qr-scans.json, photos/ (proof photos, redrawn, no EXIF), mail.log, dry-run.log
 *
 * The sponsors are Peak's own, READ ONLY from the Peak desk's files (peak-desk-data/deals/deals.json, the QuickBooks copy
 * deals/commissions-cache.json, the sponsor card's website from desk.sqlite opened read only). Nothing here writes to the desk, to
 * QuickBooks, to WordPress or to any social account.
 * Email: off until Matthew switches it on (Settings). While off, every email is written to dry-run.log instead of being sent. On, it goes from
 * Peak Partnerships through the Peak email sender (outbox-092b0f/peak/lib.php, as desk-staffmail.php does), with its do-not-email gate.
 * Drafts (website listing, social shout-out) stay in this app; Approve marks them approved and nothing is published.
 * Tests: traverse/sponsor-fulfill/tests/fulfill-test.mjs (FULFILL_* settings below work on the command line and php's test server only). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }
date_default_timezone_set('America/Denver');

const FX_PATH = '/fulfill-7ac602';
const FX_HOST = 'https://traverseplatforms.com';
const FX_MATTHEW = 'matthewsharpe@peakpickleball.us';   /* Matthew's Peak Outlook (as desk-staffmail.php SM_MATTHEW): the only test address */
const FX_JV_MAIN = 'h202611181123486ccb';               /* Matthew's main J.A.R.V.I.S. thread (as SM_JV_MAIN) */
const FX_LATE_DAYS = 3;                                 /* a handed-off task this many days past due is flagged to Matthew */
const FX_TEST_NAMES = ['matt house', 'brandon test', 'matt test', 'brqnd 2wr'];   /* the desk's test deals (desk-commissions.php CM_TEST) */

function fxTest(): bool { return in_array(PHP_SAPI, ['cli', 'cli-server'], true); }
function fxEnv(string $k): string { return fxTest() ? (string) getenv($k) : ''; }
function fxSite(): string { return dirname(__DIR__, 2); }
function fxDir(): string { $d = fxEnv('FULFILL_DATA') ?: fxSite() . '/fulfill-data'; if (!is_dir($d)) { @mkdir($d, 0700, true); @chmod($d, 0700); } return $d; }
function fxPeakDir(): string { return fxEnv('FULFILL_PEAK_DATA') ?: fxSite() . '/peak-desk-data'; }
function fxNow(): int { $n = fxEnv('FULFILL_NOW'); return ctype_digit($n) ? (int) $n : time(); }
function fxBase(): string { return (fxEnv('FULFILL_BASE') ?: FX_HOST) . FX_PATH; }
function fxJ(string $f, $def) { $s = @file_get_contents($f); if ($s === false) return $def; $j = json_decode($s, true); return is_array($j) ? $j : $def; }
function fxPut(string $f, $v): bool {
    $t = $f . '.tmp' . bin2hex(random_bytes(3));
    if (file_put_contents($t, json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)) === false) return false;
    @chmod($t, 0600); return rename($t, $f);
}
function fxLogLine(string $file, array $row): void {
    $f = fxDir() . '/' . $file;
    @file_put_contents($f, json_encode(['at' => fxNow(), 'when' => date('Y-m-d H:i', fxNow())] + $row, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);
    @chmod($f, 0600);
}
function fxClean($s, int $max = 200): string { return mb_substr(trim((string) preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/u', '', (string) $s)), 0, $max); }
function fxId(): string { return bin2hex(random_bytes(4)); }
function fxDay(int $t): string { return date('Y-m-d', $t); }
function fxOkDay(string $d): bool { return (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && strtotime($d) !== false; }
function fxUsd(int $c): string { return '$' . number_format($c / 100, $c % 100 ? 2 : 0); }

/* ---------- companies and packages ---------- */
const FX_COMPANIES = ['peak' => ['name' => 'Peak Pickleball', 'bg' => '#1F3D67', 'acc' => '#23C5E2', 'logo' => '/peak-desk-28d38d/peak-logo.png']];
/* who a manual item is handed to, by role; Matthew picks the people in Settings (no staff emails are guessed) */
const FX_ROLES = ['sign' => 'Court sign', 'memberships' => 'Memberships', 'signage' => 'Digital signage (lobby TV)', 'tabling' => 'Lobby tabling dates',
    'tournament' => 'Tournament access', 'expo' => 'Expo passes', 'exclusivity' => 'Category exclusivity'];
/* the automated extras: [name, what v1 does with it] */
const FX_EXTRAS = [
    'website' => ['Website sponsor-page listing', 'Draft here; waits for your Approve. Nothing is published.'],
    'social' => ['Social shout-out', 'Draft here; waits for your Approve. Nothing is posted.'],
    'qr' => ['Trackable QR code', 'Live: the code opens the sponsor’s site and counts scans.'],
    'google' => ['Google profile post', 'Not built yet.'],
    'perk' => ['Member perk offer', 'Not built yet.'],
    'report' => ['Monthly sponsor report', 'Not built yet (later version).'],
];
const FX_AUTO_NOTE = ['newsletter' => 'Not built yet: goes with the newsletter.'];
/** an item of a package: key, name, kind (auto|manual), role (manual), due (days after signing) */
function fxI(string $key, string $name, string $kind, string $role = '', int $due = 14): array { return ['key' => $key, 'name' => $name, 'kind' => $kind, 'role' => $role, 'due' => $due]; }
/** Peak's four tiers (desk-closeflow.php CF_TIERS, the flyer; all 24 months, sponsor pays signage) as checklists */
function fxPeakTiers(): array {
    $sign = fn(int $of) => fxI('sign', 'Logo on a court (1 of ' . $of . ')', 'manual', 'sign', 14);
    $sg = fxI('signage', 'Digital signage', 'manual', 'signage', 14);
    $nl = fxI('newsletter', 'Logo in Peak newsletters', 'auto');
    $tn = fxI('tournament', 'Tournament access', 'manual', 'tournament', 14);
    $ex = fxI('exclusivity', 'Category exclusivity', 'manual', 'exclusivity', 7);
    return [
        1 => ['price' => 650, 'items' => [$sign(6), fxI('memberships', '1 unlimited membership', 'manual', 'memberships', 7), $sg, $nl, fxI('tabling', 'Lobby tabling once a quarter', 'manual', 'tabling', 14)]],
        2 => ['price' => 850, 'items' => [$sign(4), fxI('memberships', '2 unlimited memberships', 'manual', 'memberships', 7), $sg, $nl, $tn, fxI('tabling', 'Lobby tabling once a month', 'manual', 'tabling', 14)]],
        3 => ['price' => 1650, 'items' => [$sign(2), $ex, fxI('memberships', '3 unlimited memberships', 'manual', 'memberships', 7), $sg, $nl, $tn, fxI('tabling', 'Lobby tabling once a week', 'manual', 'tabling', 14), fxI('expo', '1 expo pass a year', 'manual', 'expo', 30)]],
        4 => ['price' => 2000, 'items' => [$sign(2), $ex, fxI('memberships', '4 unlimited memberships, plus up to 10 employee monthlies', 'manual', 'memberships', 7), $sg, $nl, $tn, fxI('tabling', 'Lobby tabling up to 8 times a month', 'manual', 'tabling', 14), fxI('expo', 'Free entry to all Peak expos', 'manual', 'expo', 30)]],
    ];
}
function fxDefaultCompany(): array {
    $roles = []; foreach (FX_ROLES as $k => $l) $roles[$k] = ['name' => '', 'email' => ''];
    $extras = []; foreach (FX_EXTRAS as $k => $x) $extras[$k] = [1, 2, 3, 4];   /* every tier until Matthew says otherwise */
    return ['tiers' => fxPeakTiers(), 'extras' => $extras, 'roles' => $roles];
}

/* ---------- state ---------- */
function fxState(): array {
    $s = fxJ(fxDir() . '/state.json', []);
    $s['send'] = !empty($s['send']);
    $s['companies'] = is_array($s['companies'] ?? null) ? $s['companies'] : [];
    foreach (FX_COMPANIES as $co => $x) {
        $c = is_array($s['companies'][$co] ?? null) ? $s['companies'][$co] : []; $d = fxDefaultCompany();
        foreach (['tiers', 'extras', 'roles'] as $k) if (!is_array($c[$k] ?? null)) $c[$k] = $d[$k];
        foreach (FX_ROLES as $k => $l) if (!is_array($c['roles'][$k] ?? null)) $c['roles'][$k] = ['name' => '', 'email' => ''];
        foreach (FX_EXTRAS as $k => $l) if (!is_array($c['extras'][$k] ?? null)) $c['extras'][$k] = [];
        $c['sponsors'] = is_array($c['sponsors'] ?? null) ? $c['sponsors'] : [];
        $s['companies'][$co] = $c;
    }
    return $s;
}
/** read, change and save the state under one lock; $fn gets the state by reference and returns the answer */
function fxMutate(callable $fn) {
    $h = fopen(fxDir() . '/state.lock', 'c'); if (!$h) throw new RuntimeException('could not lock');
    flock($h, LOCK_EX);
    try { $s = fxState(); $r = $fn($s); if ($r !== false) fxPut(fxDir() . '/state.json', $s); return $r; }
    finally { flock($h, LOCK_UN); fclose($h); }
}
function fxKey(): string {
    $f = fxDir() . '/key';
    if (!is_file($f)) { $k = random_bytes(32); file_put_contents($f, $k, LOCK_EX); @chmod($f, 0600); }
    return (string) file_get_contents($f);
}
function fxB64(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function fxB64d(string $s): string { return (string) base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true); }
/** the Mark done link's token: company, sponsor, item, task number; signed with the key */
function fxToken(string $co, string $id, string $iid, int $n): string {
    $p = fxB64($co . '|' . $id . '|' . $iid . '|' . $n);
    return $p . '.' . substr(fxB64(hash_hmac('sha256', $p, fxKey(), true)), 0, 32);
}
function fxTokenRead(string $t): ?array {
    if (!preg_match('/^([A-Za-z0-9_-]{8,200})\.([A-Za-z0-9_-]{32})$/', $t, $m)) return null;
    if (!hash_equals(substr(fxB64(hash_hmac('sha256', $m[1], fxKey(), true)), 0, 32), $m[2])) return null;
    $x = explode('|', fxB64d($m[1])); if (count($x) !== 4) return null;
    return ['co' => $x[0], 'id' => $x[1], 'iid' => $x[2], 'n' => (int) $x[3]];
}

/* ---------- Peak's sponsors, read only ---------- */
function fxNorm(string $s): string { return (string) preg_replace('/[^a-z0-9]/', '', strtolower(str_replace(['&', '’', "'"], ['and', '', ''], $s))); }
function fxIsTest(string $c): bool { return in_array(strtolower(trim((string) preg_replace('/\s+/', ' ', $c))), FX_TEST_NAMES, true); }
/** the sponsor cards' website and kind, read only (desk.sqlite opened read only); [] when it can't be read */
function fxPeakCards(array $ids): array {
    $f = fxPeakDir() . '/desk.sqlite'; if (!$ids || !is_file($f) || !class_exists('PDO')) return [];
    try {
        $db = new PDO('sqlite:' . $f, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::SQLITE_ATTR_OPEN_FLAGS => PDO::SQLITE_OPEN_READONLY]);
        $q = $db->prepare('SELECT id, rec FROM company WHERE world = ? AND id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')');
        $q->execute(array_merge(['sponsor'], array_values($ids))); $o = [];
        foreach ($q as $r) { $j = json_decode((string) $r['rec'], true); if (is_array($j)) $o[(string) $r['id']] = ['site' => fxClean($j['site'] ?? '', 300), 'kind' => fxClean($j['kind'] ?? '', 80)]; }
        return $o;
    } catch (Throwable $e) { return []; }
}
/** Peak's sponsors as the desk's commissions page counts them (desk-commissions.php cmSponsors): a deal signed or with money in, test deals and
    removed ones left out; one per sponsor card */
function fxPeakSponsors(): array {
    $deals = fxJ(fxPeakDir() . '/deals/deals.json', ['deals' => []])['deals'] ?? [];
    $S = [];
    foreach ($deals as $D) {
        if (!is_array($D) || !empty($D['off']) || fxIsTest((string) ($D['company'] ?? ''))) continue;
        $pays = (array) ($D['pays'] ?? []);
        $id = (string) ($D['id'] ?? ''); if (!preg_match('/^[a-z0-9]{4,40}$/', $id)) continue;
        if (empty($D['signed']) && !$pays && !isset(FX_PENDING[$id])) continue;
        $x = $S[$id] ?? ['id' => $id, 'company' => '', 'deals' => [], 'signed' => 0, 'signer' => '', 'months' => 0, 'start' => '', 'perMonth' => 0, 'cust' => [], 'desk' => []];
        $x['company'] = (string) ($D['company'] ?? ''); $x['deals'][] = (string) ($D['did'] ?? '');
        if (!empty($D['signed'])) { $at = (int) ($D['signed']['at'] ?? 0); if ($at > $x['signed']) { $x['signed'] = $at; $x['signer'] = fxClean($D['signed']['name'] ?? '', 80); } }
        $vs = (array) ($D['versions'] ?? []); $v = $vs ? $vs[count($vs) - 1] : [];
        if (is_array($v)) {
            if ((int) ($v['months'] ?? 0) > 0) $x['months'] = (int) $v['months'];
            if (!empty($v['start'])) $x['start'] = (string) $v['start'];
            $pm = (int) ($v['totals']['perMonth'] ?? 0); if ($pm > 0) $x['perMonth'] = $pm;
        }
        if ($x['perMonth'] <= 0 && is_array($D['custom'] ?? null)) { $m = $D['custom']['monthly'] ?? null; if (is_array($m) && (int) ($m['amount'] ?? 0) > 0) $x['perMonth'] = (int) $m['amount']; }
        foreach ([$D['pay']['cust'] ?? '', $D['dpay']['cust'] ?? '', $D['ach']['cust'] ?? ''] as $c) if (preg_match('/^\d{1,20}$/', (string) $c)) $x['cust'][(string) $c] = 1;
        foreach ($pays as $p) { $a = (int) ($p['amount'] ?? 0); if ($a === 0) continue;
            $day = fxOkDay((string) ($p['day'] ?? '')) ? (string) $p['day'] : fxDay((int) ($p['at'] ?? 0));
            $x['desk'][] = ['day' => $day, 'amount' => $a, 'src' => 'Desk record (' . fxClean($p['how'] ?? '', 20) . ')']; }
        $S[$id] = $x;
    }
    $cards = fxPeakCards(array_keys($S));
    foreach ($S as $id => &$x) { $x['site'] = $cards[$id]['site'] ?? ''; $x['kind'] = $cards[$id]['kind'] ?? ''; }
    unset($x);
    return $S;
}
/* 28 Dec 2026 (Matthew: "fix the traveling toms count to $1,250"): QuickBooks entries that are not money Peak has. Traveling Tom's QuickBooks
   Payment 10462 (1 Dec, $1,250, never applied to an invoice) is the payment that bounced; they paid again 7 Dec (sales receipt), which is the
   one that counts. Keyed type:id. */
/* 31 Dec 2026 (Matthew: "Lets build out what we have, and build out placeholders"): sponsors shown here before the desk has a signature or a
   payment. Card id => why. Read only, like every desk read; nothing is written to the desk. Remove a line once the desk has the signed deal. */
const FX_PENDING = ['9947c719c7' => 'Oak & Loom: agreement printed for signing on 31 Dec; the desk has no signature yet and the $2,500 deposit isn’t recorded on the desk yet. The desk’s deal is still the 30 Dec placeholder (Tier 4, $2,000 x 24); the agreement is $130,000 to 31 May 2029.'];
const FX_NOT_MONEY = ['Payment:10462' => 'Traveling Tom’s 1 Dec payment that bounced (paid again 7 Dec)'];
/** the money each sponsor has paid: the QuickBooks copy (read only) matched by the desk's customer, else one unique name match; else the desk's records */
function fxPeakMoney(array $S): array {
    $c = fxJ(fxPeakDir() . '/deals/commissions-cache.json', []); $tx = (array) ($c['tx'] ?? []);
    $byName = []; foreach ($tx as $t) if (($t['cust'] ?? '') !== '') $byName[(string) $t['cust']] = fxNorm((string) ($t['name'] ?? ''));
    $cust = $S['cust'];
    if (!$cust) {
        $n = fxNorm($S['company']); $hit = [];
        if (strlen($n) >= 6) foreach ($byName as $cid => $cn) if ($cn !== '' && strlen($cn) >= 6 && (str_starts_with($cn, $n) || str_starts_with($n, $cn))) $hit[$cid] = 1;
        if (count($hit) === 1) $cust = $hit;
    }
    $lines = [];
    foreach ($tx as $t) {
        if (!isset($cust[(string) ($t['cust'] ?? '')]) || (int) ($t['amount'] ?? 0) === 0 || isset(FX_NOT_MONEY[($t['type'] ?? '') . ':' . ($t['id'] ?? '')])) continue;
        $ty = (string) ($t['type'] ?? '');
        $lines[] = ['day' => (string) ($t['day'] ?? ''), 'amount' => $ty === 'RefundReceipt' ? -abs((int) $t['amount']) : (int) $t['amount'],
            'src' => 'QuickBooks ' . ($ty === 'SalesReceipt' ? 'sales receipt' : ($ty === 'RefundReceipt' ? 'refund' : 'payment'))];
    }
    $from = 'quickbooks';
    if (!$lines) { $lines = $S['desk']; $from = $lines ? 'desk' : 'none'; }
    usort($lines, fn($a, $b) => strcmp($a['day'], $b['day']));
    return ['lines' => $lines, 'total' => array_sum(array_column($lines, 'amount')), 'from' => $from, 'qbAt' => (int) ($c['at'] ?? 0)];
}
/** the tier nearest a monthly price (cents); [tier, how] */
function fxGuessTier(array $tiers, int $perMonth): array {
    if ($perMonth <= 0) return [1, 'guess'];
    $best = 1; $gap = PHP_INT_MAX;
    foreach ($tiers as $n => $t) { $g = abs((int) $t['price'] * 100 - $perMonth); if ($g < $gap) { $gap = $g; $best = (int) $n; } }
    return [$best, 'price'];
}
function fxAddMonths(int $t, int $m): int { return (int) strtotime('+' . $m . ' months', $t); }

/* ---------- a sponsor's checklist ---------- */
/** the items a tier's package gives, plus the extras on for that tier */
function fxPackageItems(array $C, int $tier): array {
    $o = [];
    foreach ((array) ($C['tiers'][$tier]['items'] ?? []) as $t) $o[] = $t;
    foreach (FX_EXTRAS as $k => $x) if (in_array($tier, array_map('intval', (array) ($C['extras'][$k] ?? [])), true)) $o[] = fxI($k, $x[0], 'auto');
    return $o;
}
function fxNewItem(array $t, int $base): array {
    $kind = ($t['kind'] ?? '') === 'auto' ? 'auto' : 'manual';
    return ['iid' => fxId(), 'key' => fxClean($t['key'] ?? 'custom', 40), 'name' => fxClean($t['name'] ?? '', 160), 'kind' => $kind, 'role' => $kind === 'manual' ? fxClean($t['role'] ?? '', 40) : '',
        'due' => $kind === 'manual' ? fxDay($base + max(0, (int) ($t['due'] ?? 14)) * 86400) : '', 'status' => $kind === 'auto' ? 'auto' : 'open', 'who' => '', 'email' => '', 'proof' => null, 'task' => null];
}
/** make sure the sponsor has its state (tier, checklist, QR, drafts); $rebuild: renew the checklist from the package, keeping done items and handed-off ones */
function fxEnsure(array &$C, array $S, bool $rebuild = false): array {
    $id = $S['id']; $x = is_array($C['sponsors'][$id] ?? null) ? $C['sponsors'][$id] : [];
    if (!isset($C['tiers'][(int) ($x['tier'] ?? 0)])) { [$t, $how] = fxGuessTier($C['tiers'], (int) $S['perMonth']); $x['tier'] = $t; $x['tierHow'] = $how; }
    $base = $S['signed'] ?: fxNow();
    if (!is_array($x['items'] ?? null) || ($rebuild && empty($x['custom']))) {
        $keep = []; foreach ((array) ($x['items'] ?? []) as $it) if (in_array($it['status'] ?? '', ['done', 'sent'], true)) $keep[] = $it;
        $have = array_map(fn($i) => $i['key'] . '|' . $i['name'], $keep);
        $items = $keep;
        foreach (fxPackageItems($C, (int) $x['tier']) as $t) if (!in_array($t['key'] . '|' . $t['name'], $have, true)) $items[] = fxNewItem($t, $base);
        $x['items'] = $items; $x['built'] = fxNow();
    }
    if (!is_array($x['qr'] ?? null)) $x['qr'] = ['code' => substr(fxB64(random_bytes(6)), 0, 7), 'dest' => ''];
    if (!is_array($x['drafts'] ?? null)) $x['drafts'] = [];
    foreach (['website', 'social'] as $k) if (!is_array($x['drafts'][$k] ?? null)) $x['drafts'][$k] = ['text' => fxDraftText($k, $S), 'status' => 'draft', 'by' => '', 'at' => 0];
    if (!isset($x['term'])) $x['term'] = 0;
    $C['sponsors'][$id] = $x;
    return $x;
}
/** the first draft of a website listing or a shout-out: only what the desk knows; the rest is a [bracket] for Matthew to fill in */
function fxDraftText(string $k, array $S): string {
    $n = $S['company']; $site = $S['site'] !== '' ? $S['site'] : '[their website]';
    if ($k === 'website') return $n . "\n" . ($S['kind'] !== '' ? $S['kind'] : '[what they do, one line]') . "\n" . 'Proud sponsor of Peak Pickleball.' . "\n" . $site;
    return 'Thank you to ' . $n . ' for sponsoring Peak Pickleball! [One line about what they do.] Learn more at ' . $site . '.';
}
/** where an item stands: auto | waiting | done; with who for waiting */
function fxWho(array $C, array $it): array {
    if (($it['who'] ?? '') !== '' || ($it['email'] ?? '') !== '') return ['name' => (string) $it['who'], 'email' => (string) $it['email'], 'from' => 'item'];
    $r = $C['roles'][$it['role'] ?? ''] ?? null;
    return is_array($r) ? ['name' => (string) $r['name'], 'email' => (string) $r['email'], 'from' => 'role'] : ['name' => '', 'email' => '', 'from' => ''];
}
function fxGroup(array $it): string { return ($it['status'] ?? '') === 'done' ? 'done' : (($it['kind'] ?? '') === 'auto' ? 'auto' : 'waiting'); }
function fxLate(array $it, int $now): bool { return fxGroup($it) === 'waiting' && ($it['due'] ?? '') !== '' && (string) $it['due'] < fxDay($now); }

/** the sponsor's money, signing and renewal, with the warnings */
function fxStatus(array $S, array $x): array {
    $money = fxPeakMoney($S); $w = []; $now = fxNow();
    if (isset(FX_PENDING[$S['id']])) $w[] = ['k' => 'pending', 't' => 'Pending: ' . FX_PENDING[$S['id']]];
    if (!empty($x['custom'])) $w[] = ['k' => 'custom', 't' => 'Custom package (its own checklist, not a tier). Rebuild won’t replace it; edit items one by one.'];
    if (!$S['signed'] && $money['total'] > 0) $w[] = ['k' => 'unsigned', 't' => 'Paid but not signed: ' . fxUsd($money['total']) . ' in, no signed agreement on the desk.'];
    $term = (int) ($x['term'] ?? 0) ?: 24;
    $renew = $S['signed'] ? fxAddMonths($S['signed'], $term) : 0;
    if ($renew) { $days = (int) floor(($renew - $now) / 86400);
        if ($days < 0) $w[] = ['k' => 'renew', 't' => 'Renewal was due ' . date('j M Y', $renew) . '.'];
        elseif ($days <= 60) $w[] = ['k' => 'renew', 't' => 'Renewal due ' . date('j M Y', $renew) . ' (' . $days . ' days).']; }
    if ($S['months'] > 0 && $S['months'] !== $term) $w[] = ['k' => 'term', 't' => 'The desk’s deal is ' . $S['months'] . ' months; renewal here counts ' . $term . ' months from signing. Change the term if the deal’s is right.'];
    return ['signed' => $S['signed'] ? fxDay($S['signed']) : '', 'signer' => $S['signer'], 'perMonth' => $S['perMonth'], 'dealMonths' => $S['months'], 'start' => $S['start'], 'term' => $term,
        'renew' => $renew ? fxDay($renew) : '', 'money' => $money, 'warn' => $w];
}

/* ---------- email ---------- */
/** send one plain email. Sending off (the default): written to dry-run.log, never sent. $force: the Send-a-test button (only ever to FX_MATTHEW) */
function fxMail(array $state, string $to, string $name, string $subject, string $body, string $kind, bool $force = false): array {
    $to = strtolower(trim($to));
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return ['ok' => false, 'dry' => false, 'why' => 'no email address'];
    if ($force && $to !== FX_MATTHEW) return ['ok' => false, 'dry' => false, 'why' => 'the test goes only to ' . FX_MATTHEW];
    if (empty($state['send']) && !$force) { fxLogLine('dry-run.log', ['kind' => $kind, 'to' => $to, 'name' => $name, 'subject' => $subject, 'body' => $body]); return ['ok' => true, 'dry' => true, 'why' => '']; }
    $file = fxEnv('FULFILL_MAIL_FILE');
    if ($file !== '') { file_put_contents($file, json_encode(['to' => $to, 'subject' => $subject, 'body' => $body]) . "\n", FILE_APPEND); $r = ['ok' => true]; }
    else $r = fxGraph($to, $name, $subject, $body);
    fxLogLine('mail.log', ['kind' => $kind, 'to' => $to, 'subject' => $subject, 'ok' => !empty($r['ok']), 'why' => (string) ($r['why'] ?? '')]);
    return ['ok' => !empty($r['ok']), 'dry' => false, 'why' => (string) ($r['why'] ?? '')];
}
/** through the Peak email sender as Peak Partnerships (desk-staffmail.php smGraphOnce's way) */
function fxGraph(string $to, string $name, string $subject, string $body): array {
    try {
        $lib = fxSite() . '/public_html/outbox-092b0f/peak/lib.php';
        if (!function_exists('pmSendOne')) { if (!is_file($lib)) return ['ok' => false, 'why' => 'the Peak email sender is not on this server']; require_once $lib; }
        if (!function_exists('pmFrom') || !defined('PM_SHARED')) return ['ok' => false, 'why' => 'the Peak email sender is an older copy'];
        if (!pmConn()['connected']) return ['ok' => false, 'why' => 'Peak email is not connected to Microsoft'];
        $F = pmFrom(['sendFrom' => PM_SHARED]);
        if (strtolower((string) $F['email']) !== PM_SHARED) return ['ok' => false, 'why' => 'the sender is not ' . PM_SHARED];
        $x = pmSendOne(['to' => $to, 'name' => $name, 'subject' => $subject, 'body' => $body], null, $F);
        return !empty($x['ok']) ? ['ok' => true] : ['ok' => false, 'why' => mb_substr((string) ($x['why'] ?? 'it did not send'), 0, 200)];
    } catch (Throwable $e) { return ['ok' => false, 'why' => mb_substr($e->getMessage(), 0, 160)]; }
}
function fxTaskText(string $co, string $sponsor, array $it, string $name, string $link, bool $reminder): array {
    $due = $it['due'] !== '' ? date('l j F', (int) strtotime($it['due'])) : 'no date set';
    $cn = FX_COMPANIES[$co]['name'] ?? $co;
    $subject = ($reminder ? 'Reminder: ' : '') . $cn . ' sponsor task: ' . $it['name'] . ' for ' . $sponsor;
    $body = 'Hi' . ($name !== '' ? ' ' . $name : '') . ",\n\n"
        . ($reminder ? 'A reminder about this task for one of ' . $cn . '’s sponsors. It is due ' . $due . ".\n\n" : 'Could you take care of this for one of ' . $cn . '’s sponsors?' . "\n\n")
        . 'Sponsor: ' . $sponsor . "\nTask: " . $it['name'] . "\nDue: " . $due . "\n" . (($it['note'] ?? '') !== '' ? 'Note: ' . $it['note'] . "\n" : '')
        . "\nWhen it is done, open this link and tap Mark done. You can add a note or a photo as proof. No sign-in needed.\n" . $link . "\n\nThank you,\nMatthew Sharpe\n";
    return [$subject, $body];
}
/** Matthew through J.A.R.V.I.S. ("needs you", his main thread), the way desk-staffmail.php smTell does */
function fxTell(string $text): bool {
    $file = fxEnv('FULFILL_TELL_FILE'); if ($file !== '') { file_put_contents($file, $text . "\n", FILE_APPEND); return true; }
    $tool = fxSite() . '/assistant-private/jvdesk.php'; if (!is_file($tool)) return false;
    $php = is_file('/usr/local/bin/php') ? '/usr/local/bin/php' : 'php'; $ok = false;
    try {
        $p = @proc_open([$php, $tool, 'reply', FX_JV_MAIN, 'matthew'], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        if (is_resource($p)) { fwrite($pipes[0], $text); fclose($pipes[0]); stream_get_contents($pipes[1]); fclose($pipes[1]); fclose($pipes[2]); $ok = proc_close($p) === 0; }
    } catch (Throwable $e) { $ok = false; }
    fxLogLine('tell.log', ['ok' => $ok, 'text' => mb_substr($text, 0, 300)]);
    return $ok;
}
/** hand an item off: a task number, the signed link, the email (or the dry-run log). Changes $it. */
function fxHandOff(array $state, string $co, string $sponsor, string $id, array &$it, array $who, bool $reminder = false): array {
    if ($who['email'] === '') return ['ok' => false, 'why' => 'No one is picked for this yet. Pick a person in Settings, or type one on the item.'];
    $task = is_array($it['task'] ?? null) ? $it['task'] : ['n' => 0];
    if (!$reminder) $task['n'] = (int) ($task['n'] ?? 0) + 1;
    $link = fxBase() . '/done.php?t=' . fxToken($co, $id, $it['iid'], (int) $task['n']);
    [$sub, $body] = fxTaskText($co, $sponsor, $it, $who['name'], $link, $reminder);
    $r = fxMail($state, $who['email'], $who['name'], $sub, $body, $reminder ? 'reminder' : 'task');
    if (!$r['ok']) return ['ok' => false, 'why' => 'Not sent: ' . $r['why']];
    if ($reminder) { $task['reminded'] = fxNow(); }
    else { $task = ['n' => $task['n'], 'sent' => fxNow(), 'dry' => $r['dry'], 'to' => $who['email'], 'name' => $who['name'], 'reminded' => 0, 'flagged' => 0]; $it['status'] = 'sent'; }
    if ($r['dry'] && $reminder) $task['remDry'] = true;
    $it['task'] = $task;
    return ['ok' => true, 'dry' => $r['dry']];
}

/** the hourly run: a reminder on the due day (once) to each handed-off task, and Matthew told once when one is FX_LATE_DAYS days past due */
function fxTick(): array {
    $out = ['reminded' => 0, 'flagged' => 0];
    $sp = []; foreach (FX_COMPANIES as $co => $x) if ($co === 'peak') $sp[$co] = fxPeakSponsors();
    $tell = [];
    fxMutate(function (array &$s) use (&$out, $sp, &$tell) {
        $today = fxDay(fxNow());
        foreach ($s['companies'] as $co => &$C) foreach ($C['sponsors'] as $id => &$x) foreach ($x['items'] as &$it) {
            if (($it['status'] ?? '') !== 'sent' || !is_array($it['task'] ?? null) || ($it['due'] ?? '') === '') continue;
            $name = (string) ($sp[$co][$id]['company'] ?? $id); $task = $it['task'];
            if ($it['due'] <= $today && empty($task['reminded'])) {
                $r = fxHandOff($s, $co, $name, $id, $it, ['name' => (string) $task['name'], 'email' => (string) $task['to']], true);
                if ($r['ok']) $out['reminded']++;
            }
            $late = (int) floor((strtotime($today) - strtotime($it['due'])) / 86400);
            if ($late >= FX_LATE_DAYS && empty($it['task']['flagged'])) {
                $it['task']['flagged'] = fxNow(); $out['flagged']++;
                $line = 'Sponsor task ' . $late . ' days late: ' . $it['name'] . ' for ' . $name . ' (' . (FX_COMPANIES[$co]['name'] ?? $co) . '), with ' . ($task['name'] ?: $task['to']) . ', due ' . date('j M', (int) strtotime($it['due'])) . '. Open Sponsor fulfillment: ' . fxBase() . '/#/' . $co . '/' . $id;
                if (!empty($task['dry'])) fxLogLine('dry-run.log', ['kind' => 'flag', 'text' => $line]); else $tell[] = $line;
            }
        }
        return true;
    });
    foreach ($tell as $t) fxTell($t);
    return $out;
}
