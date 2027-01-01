<?php
/* Sponsor deals (2026-11-30, Matthew: "Go ahead and build out 1-2-3-4. Have 5 be an internal thing within my app, i cant say what percentages
   everyone else is getting"; Brandon wants to close on the tour: build the deal, sign on the tablet, pay on the spot).

   1. The deal builder: Tyler's packages (sponsor.packages) with a quantity, a term (6, 12, 24 months or any 1 to 60), a price per line, add-ons
      from the catalog (admin-edited; seeded from tools/build-add-ons.py as deal-addons.php) and custom lines. Every save is a new version of
      the deal on the card (and a proposal row in the log, so the Proposals list, the stage and the counts work as before). A price under the
      floor (an admin setting, 10% off the list price unless an add-on has its own) waits for an admin's OK before it can be signed; Matthew
      gets a push alert. An admin's own deal needs no second OK.
   2. The payment plan: pay in full, monthly or quarterly; the first payment at signing (the first period plus any set-up fees, or a deposit on
      a deal of depositFrom or more); the rest on the 1st of each month or quarter (Nathan's process: monthly invoices on the 1st).
   3. Show and sign: the page shows the sponsor a clean summary (no floors, no notes) with Peak's agreement terms (admin-edited; signing is
      refused while the placeholder is there). The signature is a PNG kept here (0600) with the signer's name, title, email, the time, the
      version and who from Peak was signed in. The card moves to Signed. The signed copy is kept as a file; Send emails it to the signer
      from Peak Partnerships (a desk email), only on that tap.
   4. Pay: desk-qbo.php (QuickBooks Online).
   5. Matthew's commission: dlMyBook(), for his own login only (dataOut never adds it for anyone else or through J.A.R.V.I.S.).
   The close order (1 Dec 2026, Brandon: "Take payment right when you get the verbal yes, then send welcome packet and receipt, then send
   contract once it's done"): payment no longer waits for a signature. Take payment (QuickBooks) and Paid outside QuickBooks work on a saved
   proposal (once any price under the floor has its OK); the email goes to the card's best contact (or one typed) until someone signs. Once a
   payment is recorded or an invoice made, that proposal can't be changed or removed (a new proposal is made instead). The receipt and the
   welcome package go from the paid proposal (desk-contracts.php ctDealPost); Send to sign is offered after them on the page. The commission
   (dlMyBook) is unchanged: it counts signed deals, as before.

   Everything is in DATA_DIR/deals/ (0700): deals.json (the deals), settings.json (floor, deposit, catalog, terms), sig-<deal>.png,
   copy-<deal>.html, key (signs the sponsor's copy link), mybook.json (Matthew's in/out ticks), and QuickBooks' files (desk-qbo.php). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const DL_PLACEHOLDER = '[PLACEHOLDER: Peak Pickleball’s sponsorship agreement terms go here. Brandon and Tyler supply the wording. The desk will not take a signature until this text is replaced.]';
const DL_PLANS = ['full' => 'Pay in full', 'monthly' => 'Monthly', 'quarterly' => 'Quarterly'];
const DL_MY_NEW = 10; const DL_MY_REC = 5;   /* Matthew's own rates (26 Nov, in writing): only ever read inside dlMyBook, for his login */

function dlDir(): string { $d = DATA_DIR . '/deals'; if (!is_dir($d)) { @mkdir($d, 0700, true); @chmod($d, 0700); } return $d; }
function dlJ(string $f, $def) { $s = @file_get_contents(dlDir() . '/' . $f); if ($s === false) return $def; $j = json_decode($s, true); return is_array($j) ? $j : $def; }
function dlW(string $f, $v): bool {
    $t = dlDir() . '/' . $f . '.tmp' . bin2hex(random_bytes(3));
    if (file_put_contents($t, json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)) === false) return false;
    @chmod($t, 0600); return rename($t, dlDir() . '/' . $f);
}
function dlLock(callable $fn) {
    $fh = fopen(dlDir() . '/deals.lock', 'c'); if (!$fh) throw new RuntimeException('No deals lock.');
    flock($fh, LOCK_EX); try { return $fn(); } finally { flock($fh, LOCK_UN); fclose($fh); }
}
function dlKey(): string {
    $f = dlDir() . '/key'; $h = trim((string) @file_get_contents($f));
    if (!preg_match('/^[0-9a-f]{64}$/D', $h)) { if (is_file($f)) throw new RuntimeException('deals key damaged'); $h = bin2hex(random_bytes(32)); file_put_contents($f, $h, LOCK_EX); @chmod($f, 0600); }
    return (string) hex2bin($h);
}
function dlLog(array $row): void {
    if (defined('DESK_VIA')) $row['via'] = DESK_VIA; if (defined('DESK_GO')) $row['go'] = DESK_GO;   /* 4 Dec 2026: what J.A.R.V.I.S. did for Matthew, and his words for a send */
    @file_put_contents(dlDir() . '/deals.log', jline($row + ['at' => time()]), FILE_APPEND | LOCK_EX); @chmod(dlDir() . '/deals.log', 0600);
}

/* ---- the settings (admins): floor, deposit, catalog, terms ---- */
function dlCatalogSeed(): array { $a = @include __DIR__ . '/deal-addons.php'; return is_array($a) ? $a : []; }
function dlConf(): array {
    $s = dlJ('settings.json', []);
    $terms = (string) ($s['terms'] ?? ''); if (trim($terms) === '') $terms = DL_PLACEHOLDER;
    /* 3 Dec 2026 (Matthew, "Close this sponsor"): the deposit is part of the first payment, half of it by default (depositPct, % of the first
       payment), taken on every deal (depositFrom 0: a deal of $X or more, if an admin sets it). Before: a 25% deposit of the deal as the first payment from $50,000. */
    return ['floorPct' => (int) ($s['floorPct'] ?? 10), 'depositFrom' => (int) ($s['depositFrom'] ?? 0), 'depositPct' => (int) ($s['depositPct'] ?? 50),
        'catalog' => is_array($s['catalog'] ?? null) ? $s['catalog'] : dlCatalogSeed(), 'terms' => $terms, 'placeholder' => dlIsPlaceholder($terms),
        'termsBy' => (string) ($s['termsBy'] ?? ''), 'termsAt' => (int) ($s['termsAt'] ?? 0), 'qboItem' => (string) ($s['qboItem'] ?? '')];
}
function dlIsPlaceholder(string $t): bool { return trim($t) === '' || stripos($t, '[PLACEHOLDER') !== false; }
function dlMoney($v): ?float { if ($v === null || $v === '') return null; $x = (float) preg_replace('/[^\d.]/', '', (string) $v); return max(0.0, min(10000000.0, round($x, 2))); }
function dlSetSave(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $s = dlJ('settings.json', []); $now = time();
        if (array_key_exists('floorPct', $b)) { $f = (int) $b['floorPct']; if ($f < 0 || $f > 90) return ['error' => 'The floor is a discount from 0% to 90%.']; $s['floorPct'] = $f; }
        if (array_key_exists('depositFrom', $b)) $s['depositFrom'] = (int) (dlMoney($b['depositFrom']) ?? 0);
        if (array_key_exists('depositPct', $b)) { $p = (int) $b['depositPct']; if ($p < 0 || $p > 100) return ['error' => 'The deposit is 0% to 100% of the first payment.']; $s['depositPct'] = $p; }
        if (array_key_exists('qboItem', $b)) $s['qboItem'] = clean($b['qboItem'], 100);
        if (is_array($b['catalog'] ?? null)) {
            $c = []; $seen = [];
            foreach (array_slice($b['catalog'], 0, 120) as $x) {
                if (!is_array($x)) continue; $nm = clean($x['name'] ?? '', 90); if ($nm === '') continue;
                $k = preg_match('/^[a-z0-9-]{1,24}$/', (string) ($x['k'] ?? '')) ? (string) $x['k'] : 'a' . substr(sha1($nm . microtime()), 0, 7);
                if (isset($seen[$k])) $k .= '-' . count($seen); $seen[$k] = 1;
                $m = dlMoney($x['monthly'] ?? null); $fl = dlMoney($x['floor'] ?? null);
                if ($m !== null && $fl !== null && $fl > $m) return ['error' => '“' . $nm . '”: the floor is above the price.'];
                $c[] = ['k' => $k, 'name' => $nm, 'cat' => clean($x['cat'] ?? '', 40), 'text' => clean($x['text'] ?? '', 240), 'monthly' => $m, 'setup' => dlMoney($x['setup'] ?? 0) ?? 0.0, 'floor' => $fl, 'on' => !array_key_exists('on', $x) || !empty($x['on'])];
            }
            $s['catalog'] = $c;
        }
        if (array_key_exists('terms', $b)) {
            $t = trim(str_replace("\r", '', (string) $b['terms'])); if (mb_strlen($t) > 30000) return ['error' => 'Keep the terms under 30,000 characters.'];
            if ($t !== (string) ($s['terms'] ?? '')) { $s['terms'] = $t; $s['termsBy'] = $me; $s['termsAt'] = $now; }
        }
        $s['by'] = $me; $s['at'] = $now;
        if (!dlW('settings.json', $s)) return ['error' => 'The settings could not be saved.'];
        dlLog(['t' => 'settings', 'by' => $me, 'keys' => array_values(array_intersect(array_keys($b), ['floorPct', 'depositFrom', 'depositPct', 'catalog', 'terms', 'qboItem']))]);
        return ['ok' => true];
    });
}

/* ---- the sums (the page does the same in dealCalc(), so the totals are live; the server's are the ones kept) ----
   in: pk [{k, qty, price}] (Tyler's packages, price a year), ad [{k, qty, price (a month), waive}] (the catalog), cu [{name, amount, per:
   once|month|year}], months, plan, first (dollars, optional), start (a day). Money is kept in cents. */
function dlCalc(array $in, array $conf, array $packages): array {
    $M = (int) ($in['months'] ?? 12); if ($M < 1 || $M > 60) return ['error' => 'The term is 1 to 60 months.'];
    $plan = (string) ($in['plan'] ?? 'monthly'); if (!isset(DL_PLANS[$plan])) $plan = 'monthly';
    $start = (string) ($in['start'] ?? ''); if (!okDay($start)) $start = date('Y-m-d');
    $fp = max(0, min(90, (int) $conf['floorPct']));
    $PK = []; foreach ($packages as $p) $PK[(string) ($p['k'] ?? substr(sha1((string) $p['name']), 0, 6))] = $p;
    $CT = []; foreach ($conf['catalog'] as $c) $CT[(string) $c['k']] = $c;
    $lines = []; $below = [];
    /* 13 Dec 2026 (Matthew: "Make it simplfied, type of sponsor, how much, for how long ..."): the simplified form (desk-closeflow.php) is one
       line a month named by the type of sponsor (or the tier); its fields are kept on the version ('simple'). The packages and the catalog
       below are Classic and stay for every proposal made with them. */
    $simple = function_exists('cfSimpleIn') && array_key_exists('simple', $in) ? cfSimpleIn($in['simple']) : null;
    if ($simple) {
        if ($simple['amount'] === null || $simple['amount'] <= 0) return ['error' => 'Type how much a month.'];
        $nm = $simple['type'] !== '' ? $simple['type'] : ($simple['tier'] ? cfTierName($simple['tier']) . ' sponsorship' : 'Sponsorship');
        $in['pk'] = []; $in['ad'] = []; $in['cu'] = [['name' => mb_substr($nm, 0, 100), 'amount' => $simple['amount'], 'per' => 'month']];
    }
    foreach (array_slice((array) ($in['pk'] ?? []), 0, 30) as $x) {
        if (!is_array($x)) continue; $p = $PK[(string) ($x['k'] ?? '')] ?? null; if (!$p) return ['error' => 'A package in this proposal is no longer on the list. Take it out and add it again.'];
        $q = max(1, min(50, (int) ($x['qty'] ?? 1))); $list = (float) $p['price']; $pr = dlMoney($x['price'] ?? null) ?? $list;
        $floor = round($list * (100 - $fp) / 100, 2); $lo = $pr + 0.001 < $floor;
        $lines[] = ['kind' => 'pk', 'k' => (string) $x['k'], 'name' => (string) $p['name'], 'qty' => $q, 'list' => $list, 'price' => $pr, 'per' => 'year', 'floor' => $floor, 'below' => $lo,
            'value' => (int) round($pr * 100 * $q * $M / 12), 'once' => 0];
        if ($lo) $below[] = (string) $p['name'];
    }
    foreach (array_slice((array) ($in['ad'] ?? []), 0, 40) as $x) {
        if (!is_array($x)) continue; $c = $CT[(string) ($x['k'] ?? '')] ?? null; if (!$c) return ['error' => 'An add-on in this proposal is no longer in the catalog. Take it out and add it again.'];
        $q = max(1, min(50, (int) ($x['qty'] ?? 1))); $list = $c['monthly'] === null ? null : (float) $c['monthly'];
        $pr = dlMoney($x['price'] ?? null); if ($pr === null) { if ($list === null) return ['error' => '“' . $c['name'] . '” has no catalog price: type the monthly price.']; $pr = $list; }
        $floor = $c['floor'] !== null ? (float) $c['floor'] : ($list !== null ? round($list * (100 - $fp) / 100, 2) : null);
        $lo = $floor !== null && $pr + 0.001 < $floor; $waive = !empty($x['waive']); $setup = (float) ($c['setup'] ?? 0);
        $once = $waive ? 0 : (int) round($setup * 100 * $q);
        $lines[] = ['kind' => 'ad', 'k' => (string) $x['k'], 'name' => (string) $c['name'], 'qty' => $q, 'list' => $list, 'price' => $pr, 'per' => 'month', 'floor' => $floor, 'below' => $lo,
            'setup' => $setup, 'waive' => $waive, 'value' => (int) round($pr * 100 * $q * $M) + $once, 'once' => $once];
        if ($lo) $below[] = (string) $c['name'];
    }
    foreach (array_slice((array) ($in['cu'] ?? []), 0, 20) as $x) {
        if (!is_array($x)) continue; $nm = clean($x['name'] ?? '', 100); $a = dlMoney($x['amount'] ?? null); if ($nm === '' && $a === null) continue;
        if ($nm === '') return ['error' => 'Give the custom line a name.']; if ($a === null) return ['error' => 'Give “' . $nm . '” an amount.'];
        $per = in_array($x['per'] ?? '', ['once', 'month', 'year'], true) ? (string) $x['per'] : 'once';
        $v = $per === 'once' ? (int) round($a * 100) : ($per === 'month' ? (int) round($a * 100 * $M) : (int) round($a * 100 * $M / 12));
        $lines[] = ['kind' => 'cu', 'k' => '', 'name' => $nm, 'qty' => 1, 'list' => null, 'price' => $a, 'per' => $per, 'floor' => null, 'below' => false, 'value' => $v, 'once' => $per === 'once' ? $v : 0];
    }
    if (!$lines) return ['error' => 'Add at least one package, add-on or line.'];
    $total = array_sum(array_column($lines, 'value')); $once = array_sum(array_column($lines, 'once')); $rec = $total - $once;
    if ($total <= 0) return ['error' => 'The proposal comes to $0. Add a price.'];
    $N = $plan === 'full' ? 1 : ($plan === 'quarterly' ? (int) ceil($M / 3) : $M); $step = $plan === 'quarterly' ? 3 : 1;
    $period = (int) round($rec / $N);
    /* 4 Dec 2026 (Matthew, Travelin Toms): an intro price, the first few payments lower, then the usual payment; monthly plan only; an admin's */
    $iN = (int) ($in['introN'] ?? 0); $iA = dlMoney($in['introAmt'] ?? null); $intro = null;
    if ($iN > 0 || $iA !== null) {
        if ($plan !== 'monthly') return ['error' => 'An intro price works on the monthly plan only.'];
        if ($iN < 1 || $iN >= $N) return ['error' => 'The intro price covers 1 to ' . ($N - 1) . ' payments.'];
        if ($iA === null || (int) round($iA * 100) < 1 || (int) round($iA * 100) >= $period) return ['error' => 'The intro payment is less than the usual ' . dlUsd($period) . '.'];
        $intro = ['n' => $iN, 'amount' => (int) round($iA * 100)]; $cut = $iN * ($period - $intro['amount']); $total -= $cut; $rec -= $cut;
    }
    $dfirst = $plan === 'full' ? $total : min($total, ($intro ? $intro['amount'] : $period) + $once);
    $fIn = $intro ? null : dlMoney($in['first'] ?? null); $first = $fIn === null ? $dfirst : max(1, min($total, (int) round($fIn * 100)));
    /* the deposit (3 Dec 2026, "Close this sponsor"): taken today as part of the first payment (half of it by default, a setting), the rest of the
       first payment invoiced once they sign; it no longer changes the payments. Editable per proposal (depAmt, dollars). depOf marks the new rule. */
    $big = $conf['depositPct'] > 0 && $total >= $conf['depositFrom'] * 100;
    $depDef = $big ? max(1, min($first, (int) round($first * $conf['depositPct'] / 100))) : 0;
    $useDep = array_key_exists('deposit', $in) && $in['deposit'] !== null ? !empty($in['deposit']) && $big : $big;
    if ($simple) $useDep = $big;   /* 13 Dec 2026: the new form has no deposit toggle; the Take deposit bubble sets the amount (desk-closeflow.php cfDepAmt) */
    $dIn = $useDep && !$simple ? dlMoney($in['depAmt'] ?? null) : null; $depAmt = $dIn === null ? $depDef : max(1, min($first, (int) round($dIn * 100)));
    $rest = $total - $first; $F = $N - 1; if ($F < 1 && $rest > 0) $F = 1; if ($rest <= 0) $F = 0;
    $sched = [['n' => 1, 'date' => '', 'label' => 'First payment', 'amount' => $first]];
    if ($F > 0 && $intro) {
        $d0 = new DateTime(substr($start, 0, 7) . '-01'); $left = $rest;
        for ($i = 1; $i <= $F; $i++) { $a = $i === $F ? $left : ($i + 1 <= $intro['n'] ? $intro['amount'] : $period); $left -= $a; $sched[] = ['n' => $i + 1, 'date' => (clone $d0)->modify('+' . $i . ' months')->format('Y-m-d'), 'label' => '', 'amount' => $a]; }
    } elseif ($F > 0) {
        $each = intdiv($rest, $F); $d0 = new DateTime(substr($start, 0, 7) . '-01');
        for ($i = 1; $i <= $F; $i++) { $d = (clone $d0)->modify('+' . ($i * $step) . ' months'); $sched[] = ['n' => $i + 1, 'date' => $d->format('Y-m-d'), 'label' => '', 'amount' => $i === $F ? $rest - $each * ($F - 1) : $each]; }
    }
    return ['lines' => $lines, 'months' => $M, 'plan' => $plan, 'start' => $start, 'below' => array_values(array_unique($below)),
        'totals' => ['total' => $total, 'once' => $once, 'rec' => $rec, 'perMonth' => (int) round($rec / $M), 'perYear' => (int) round($rec * 12 / $M), 'first' => $first, 'period' => $period, 'n' => count($sched)],
        'deposit' => $useDep, 'depositOk' => $big, 'depositAmt' => $depAmt, 'depositSet' => $dIn !== null, 'depOf' => 'first', 'schedule' => $sched,
        'intro' => $intro, 'special' => dlSpecialIn($in['special'] ?? '')]
        + (function_exists('cfExclIn') ? ['excl' => cfExclIn($in['excl'] ?? null)] : []) + ($simple ? ['simple' => $simple] : []);
}
/** special terms for one sponsor (4 Dec 2026, Matthew, Travelin Toms): plain text, kept as typed (paragraphs), on the agreement under its own heading */
function dlSpecialIn($t): string { $t = trim(str_replace(["\r\n", "\r"], "\n", (string) $t)); $t = (string) preg_replace("/\n{3,}/", "\n\n", (string) preg_replace('/[ \t]+/', ' ', $t)); return mb_substr($t, 0, 6000); }

/* ---- the deals ---- */
function dlAll(): array { return dlJ('deals.json', ['deals' => []])['deals'] ?? []; }
/** 11 Dec 2026 (Zenith and Sky Vending): a proposal with an agreement of its own (desk-contracts.php ctCustomSet explains), else null */
function dlCustom(?array $D): ?array { $x = $D['custom'] ?? null; return is_array($x) && trim((string) ($x['text'] ?? '')) !== '' ? $x : null; }
/** what its one payment is called on the emails, the autopay page, QuickBooks and the eCheck ("the Launch Period fee (Section 5)") */
function dlCustomFee(array $cu): string { $f = trim((string) ($cu['fee'] ?? '')); $r = trim((string) ($cu['feeRef'] ?? '')); return ($f !== '' ? $f : 'payment') . ($r !== '' ? ' (' . $r . ')' : ''); }
/** 11 Dec 2026, late (Matthew: "make sure its an ach payment that will automatically withdrawl starting on the 4th month date at the fixed rate
    $1000"; month 1 counts from the Operational Start Date: "if the contract says that then thats what they agreed to"): an agreement of its own
    may carry a monthly series (custom.monthly, set from the server: php desk.php dealmonthly): amount (cents), n payments, on the day-th of each
    calendar month, the first in month `from` of the term counted from the Operational Start Date; fee and feeRef name it. Else null. */
function dlCustomMonthly(?array $D): ?array {
    $cu = dlCustom($D); $m = is_array($cu['monthly'] ?? null) ? $cu['monthly'] : null; if (!$m) return null;
    $a = (int) ($m['amount'] ?? 0); $n = (int) ($m['n'] ?? 0); $d = (int) ($m['day'] ?? 0); $f = (int) ($m['from'] ?? 0);
    return $a > 0 && $n >= 1 && $n <= 36 && $d >= 1 && $d <= 28 && $f >= 1 && $f <= 24 ? ['amount' => $a, 'n' => $n, 'day' => $d, 'from' => $f, 'fee' => (string) ($m['fee'] ?? 'Monthly fee'), 'feeRef' => (string) ($m['feeRef'] ?? '')] : null;
}
function dlLast(array $D): array { return $D['versions'][count($D['versions']) - 1]; }
function dlStatus(array $D): string {
    if (!empty($D['off'])) return 'off';
    if (!empty($D['pay']['paid'])) return 'paid'; if (!empty($D['signed'])) return 'signed';
    $a = dlLast($D)['appr'] ?? null; return $a ? ($a['state'] === 'ok' ? 'approved' : ($a['state'] === 'no' ? 'declined' : 'wait')) : 'draft';
}
/** what the page gets (sellers and admins): the deals, without the signature file's name or the copy's token */
/* 9 Dec 2026 (Matthew: "mark which ever are proposals bria landed it should say her name underneath if she was the one that booked the tour.
   If it was from brandon or scott put their name under. even if i am the one that adds it in there or you add it in there lets reference the
   tour sheet and try to determine who is belongs to and if there isnt a clear person just put my name under it"): who landed a proposal.
   A name set on the proposal ('credit') wins; else whoever booked the company's latest tour (a person, not the booking link's Peak email);
   else whoever made the proposal (Matthew when he or J.A.R.V.I.S. adds it). */
function dlCredit(array $D, array $tours): string {
    if (!empty($D['credit']['name'])) return (string) $D['credit']['name'];
    usort($tours, fn($a, $b) => ((int) ($b['at'] ?? 0)) <=> ((int) ($a['at'] ?? 0)));
    foreach ($tours as $t) { $by = trim((string) ($t['by'] ?? '')); if ($by !== '' && $by !== PE_BY && !preg_match('/j\.?a\.?r\.?v\.?i\.?s|automatic/i', $by)) return $by; }
    return (string) ($D['by'] ?? '') !== '' ? (string) $D['by'] : 'Matthew Sharpe';
}
function dlOut(): array {
    $o = []; $CA = function_exists('ctAll') ? ctAll() : null; $cts = $CA['c'] ?? [];
    $TB = []; if (function_exists('toursOf')) foreach (toursOf('sponsor') as $t) $TB[(string) ($t['id'] ?? '')][] = $t;
    foreach (dlAll() as $D) {
        $x = $D; $x['status'] = dlStatus($D);
        if (!empty($x['signed'])) { unset($x['signed']['sig'], $x['signed']['ua']); $x['signed']['hasSig'] = !empty($D['signed']['sig']) && is_file(dlDir() . '/' . $D['signed']['sig']); }
        if (!empty($x['pay'])) unset($x['pay']['cust']); if (!empty($x['dpay'])) unset($x['dpay']['cust']);
        unset($x['ach']); if (function_exists('achOutOf') && ($ao = achOutOf($D)) !== null) $x['ach'] = $ao;   /* 7 Dec: autopay, without the bank's id, the IP, the device or the words */
        if (function_exists('achMonthlyOut') && ($mo = achMonthlyOut($D)) !== null) $x['monthly'] = $mo; unset($x['opStart']);   /* 11 Dec, late: the Operational Start Date and the monthly series */
        $x['close'] = dlClose($D, $cts, $CA); unset($x['ip']); if (function_exists('cfIpOut') && $x['close']['flow'] === 'new') $x['ip'] = cfIpOut($D);   /* 13 Dec: the in-person step, without the tick's IP */
        $x['credit'] = dlCredit($D, $TB[(string) ($D['id'] ?? '')] ?? []);
        /* 14 Dec 2026: the QuickBooks invoices box (read on a tap) once QuickBooks knows the sponsor, and whether the repeating invoice can be made */
        if (function_exists('qbRecurWhyNot') && (!empty($D['signed']) || !empty($D['pay']['inv']) || !empty($D['dpay']['inv']) || !empty($D['pays']))) { $x['qbList'] = true; if (!empty($D['signed'])) $x['qbRecur'] = ['why' => qbRecurWhyNot($D)]; }
        $o[] = $x;
    }
    usort($o, fn($a, $b) => ($b['at'] ?? 0) <=> ($a['at'] ?? 0));
    return $o;
}
function dlConfOut(bool $admin): array {
    $c = dlConf(); $o = ['floorPct' => $c['floorPct'], 'depositFrom' => $c['depositFrom'], 'depositPct' => $c['depositPct'], 'catalog' => array_values(array_filter($c['catalog'], fn($x) => $admin || !empty($x['on']))),
        'terms' => $c['terms'], 'placeholder' => $c['placeholder'], 'plans' => DL_PLANS, 'qbo' => qbOut($admin)]
        + (function_exists('cfTiersOut') ? ['tiers' => cfTiersOut(), 'flow' => cfConfFlow()] : []);   /* 13 Dec 2026: the simplified form's tiers and the Close flow setting */
    if ($admin) { $o['termsBy'] = $c['termsBy']; $o['termsAt'] = $c['termsAt']; $o['qboItem'] = $c['qboItem']; }
    $o['cardRest'] = QB_CARD_REST;   /* 14 Dec 2026: the later invoices take a card too */
    if ($admin && function_exists('achSwitch')) $o['ach'] = achSwitch() + ['api' => achApiOn(), 'why' => achWhyNot(), 'env' => achEnv(), 'scope' => achScope(), 'captcha' => achCaptcha() !== null];   /* 7 Dec: ACH autopay */
    return $o;
}
/** the old proposal row's lines (name, price, qty, per), for the Proposals list, the Report and the signed record */
function dlLegacyLines(array $ver): array {
    $o = [];
    foreach ($ver['lines'] as $l) {
        if ($l['kind'] === 'cu' && $l['per'] === 'once') { $o[] = ['name' => $l['name'], 'price' => (int) round($l['price']), 'qty' => 1, 'per' => 'once']; continue; }
        $o[] = ['name' => $l['name'], 'price' => (int) round($l['price']), 'qty' => (int) $l['qty'], 'per' => $l['per']];
    }
    return $o;
}

function dlSave(array $b, string $me, string $role): array {
    $id = (string) ($b['id'] ?? ''); $R = recs('sponsor')[$id] ?? null; if (!$R || !empty($R['off'])) return ['error' => 'No such company.', 'code' => 404];
    /* special terms and an intro price are an admin's (4 Dec 2026); a seller's new version keeps them as they were */
    $prev = ($b['did'] ?? '') !== '' && isset(dlAll()[(string) $b['did']]) ? dlLast(dlAll()[(string) $b['did']]) : null;
    $was = ['special' => (string) ($prev['special'] ?? ''), 'introN' => (int) ($prev['intro']['n'] ?? 0), 'introAmt' => isset($prev['intro']) ? $prev['intro']['amount'] / 100 : null];
    foreach (['special', 'introN', 'introAmt'] as $k) if (!array_key_exists($k, $b)) $b[$k] = $was[$k];
    /* 13 Dec 2026 (Matthew: "give brandon and scott acess to special terms. Tyler does not need permission to special terms"): special terms = an admin
       or a Peak lead (Brandon Long, Scott Wilson); the intro price stays an admin's */
    /* 13 Dec 2026 (Matthew: "Brandon and scott should have full acess to the proposal/make propsoals and all functionalities that come with that"):
       special terms and the intro price = an admin or a proposal lead (prAll: Matthew, Brandon Long, Scott Wilson) */
    if (!prAll($me, $role) && (dlSpecialIn($b['special']) !== $was['special'] || (int) $b['introN'] !== $was['introN'] || dlMoney($b['introAmt']) != $was['introAmt'])) return ['error' => 'Special terms and an intro price are set by Matthew, Brandon or Scott.', 'code' => 403];
    $c = dlCalc($b, dlConf(), settingOf('sponsor', 'packages', [])); if (isset($c['error'])) return $c;
    $res = dlLock(function () use ($b, $me, $role, $R, $id, $c) {
        $all = dlJ('deals.json', ['deals' => []]); $now = time(); $did = (string) ($b['did'] ?? '');
        if ($did !== '') { $D = $all['deals'][$did] ?? null; if (!$D || $D['id'] !== $id) return ['error' => 'No such proposal.', 'code' => 404]; if (!empty($D['signed'])) return ['error' => 'That proposal is signed. Make a new proposal to change it.', 'code' => 409];
            if (dlMoneyIn($D)) return ['error' => 'That proposal has a payment (or an invoice) on it. Use Change terms for its price, length or start, or make a new proposal.', 'code' => 409]; }
        else { $did = 'd' . bin2hex(random_bytes(5)); $D = ['did' => $did, 'id' => $id, 'company' => (string) $R['name'], 'by' => $me, 'at' => $now, 'versions' => []]; }
        $v = count($D['versions']) + 1;
        if ($v > 1 && function_exists('ctOnNewVersion')) ctOnNewVersion($did, $me);   /* a contract link out for the old version is voided (2026-11-30, desk-contracts.php) */
        $appr = null; if ($c['below']) $appr = prAll($me, $role) && !defined('DESK_VIA') ? ['state' => 'ok', 'by' => $me, 'at' => $now, 'why' => 'Made by ' . ($role === 'admin' ? 'an admin' : $me)] : ['state' => 'wait', 'at' => $now];
        $ver = ['v' => $v, 'by' => $me, 'at' => $now, 'to' => clean($b['to'] ?? '', 120), 'note' => clean($b['note'] ?? '', 1200), 'pid' => bin2hex(random_bytes(5)), 'appr' => $appr] + $c;
        $D['versions'][] = $ver; $D['at'] = $now; $D['company'] = (string) $R['name']; $all['deals'][$did] = $D;
        if (!dlW('deals.json', $all)) return ['error' => 'The proposal could not be saved.', 'code' => 500];
        dlLog(['t' => 'save', 'did' => $did, 'v' => $v, 'id' => $id, 'by' => $me, 'total' => $c['totals']['total'], 'below' => $c['below']]);
        return ['ok' => true, 'did' => $did, 'v' => $v, 'pid' => $ver['pid'], 'wait' => $appr && $appr['state'] === 'wait', 'ver' => $ver];
    });
    if (empty($res['ok'])) return $res;
    $ver = $res['ver']; unset($res['ver']);
    /* the proposal row (the Proposals list, Proposal sent, the counts) */
    withLock(function () use ($id, $ver, $res, $me, $R) {
        $now = time(); $rows = [['t' => 'proposal', 'pid' => $ver['pid'], 'id' => $id, 'lead' => $id, 'company' => $R['name'], 'to' => $ver['to'], 'lines' => dlLegacyLines($ver),
            'total' => (int) round($ver['totals']['total'] / 100), 'note' => '', 'did' => $res['did'], 'v' => $ver['v'], 'months' => $ver['months'], 'by' => $me, 'at' => $now]];
        $to = forwardTo('sponsor', (string) recs('sponsor')[$id]['stage'], 'proposal'); if ($to !== '') $rows[] = rowStage('sponsor', $id, $to, $me, $now);
        commit('sponsor', $rows);
    });
    if ($res['wait']) { try { alPush(IN_OWNER, 'Needs your OK: ' . $R['name'] . ' proposal (v' . $ver['v'] . ', ' . dlUsd($ver['totals']['total']) . ') is below the floor on ' . implode(', ', $ver['below']) . '. From ' . $me . '.', './#card/sponsor/' . $id, 'peakdesk-deal-' . $res['did']); } catch (Throwable $e) { error_log('peak desk deal alert: ' . $e->getMessage()); } }
    return $res;
}
function dlUsd(int $c): string { return '$' . number_format($c / 100, $c % 100 ? 2 : 0); }

/* ---- Change terms (9 Dec 2026, Matthew: "Let's make it so that we can change prices and duration within the app. Whenever we are changing
   terms, especially lower, it's usually at the request of the client."). Before this, a proposal with money in could not get a new version
   ("make a new proposal") and a new version voided the agreement link, so each change took a new link and a new email (Natalie Ball's 6
   months and Casey's 90 days were done by hand with server scripts on 8 and 9 Dec).
   An admin (and J.A.R.V.I.S. on Matthew's words, --go) changes the price per payment (each priced line, or one price when there is one),
   the number of months and the start, with a required "Why / who asked", and says how what they already paid applies: in order (it counts
   toward the first payment; the rest of the first payment is invoiced as before) or carried over (Casey: $1,250 paid on a $1,000 first
   payment makes the first payment $1,250 and the next $750). It is a new version like any other (the proposal row, the stage, the
   Proposals list, Peak numbers, the close steps, the pay links and autopay all read the last version), with 'change' on it: why, the short
   line, what it was before.
   The agreement LINK: an open one (sent, not signed) keeps its address and shows the new version from now on; the old version's text, its
   views and when it was replaced stay on the contract (vhist), and the page says "Updated <date>: <line>." A link the sponsor already signed
   (signed, or waiting for Peak's countersign) is kept as the record and a new link is needed (Send to sign, or the email option below). A
   signed proposal may change too: the signature is kept (signedWas) and the new version must be signed again; autopay set up for the old
   payments is stopped (they set it up again after signing) and QuickBooks invoices made for the old terms are flagged for Matthew.
   "Email them the updated agreement" (off by default): through the desk's own email path and its rules (dmSend: desk emails on, Don't
   contact), the same link with a short note, or a new link (ctSend) when none is open. A price under the floor still waits for Matthew's
   OK (an admin's own change is its own OK, as for proposals); while it waits the link shows nothing to sign and nothing is emailed. ---- */
const DL_APPLY = ['order' => 'In order: what they paid counts toward the first payment', 'carry' => 'Carry anything paid over the first payment into the next payment'];
/** what they have paid on this proposal, in cents */
function dlPaidSum(array $D): int { return array_sum(array_map(fn($p) => max(0, (int) ($p['amount'] ?? 0)), (array) ($D['pays'] ?? []))); }
/** dlCalc's input from a version and the changes asked for: prices (line index => price, as the line is priced), or price (per payment,
    when only one line repeats), months, start, intro (kept unless given) */
function dlTermsIn(array $v0, array $b): array {
    $M = array_key_exists('months', $b) && $b['months'] !== '' && $b['months'] !== null ? (int) $b['months'] : (int) $v0['months'];
    $start = okDay((string) ($b['start'] ?? '')) ? (string) $b['start'] : (string) $v0['start'];
    $P = is_array($b['prices'] ?? null) ? $b['prices'] : [];
    $rec = array_keys(array_filter($v0['lines'], fn($l) => $l['per'] !== 'once'));
    if (($b['price'] ?? '') !== '' && ($b['price'] ?? null) !== null) {
        $pp = dlMoney($b['price']); if (!$pp) return ['error' => 'Type the price per payment.'];
        if (count($rec) !== 1) return ['error' => 'This proposal has ' . (count($rec) ? 'more than one priced line' : 'no line that repeats') . ': change each line’s price instead.'];
        if ($v0['plan'] === 'full') return ['error' => 'A pay-in-full proposal has one payment: change the line’s price instead.'];
        $l = $v0['lines'][$rec[0]]; $mult = ($v0['plan'] === 'quarterly' ? 3 : 1) * max(1, (int) $l['qty']);
        $P[$rec[0]] = round($pp / $mult * ($l['per'] === 'year' ? 12 : 1), 2);
    }
    $in = ['pk' => [], 'ad' => [], 'cu' => [], 'months' => $M, 'plan' => (string) $v0['plan'], 'start' => $start, 'special' => (string) ($v0['special'] ?? ''),
        'deposit' => !empty($v0['deposit']), 'depAmt' => !empty($v0['depositSet']) ? ((int) $v0['depositAmt']) / 100 : null];
    $in['introN'] = array_key_exists('introN', $b) ? (int) $b['introN'] : (int) ($v0['intro']['n'] ?? 0);
    $in['introAmt'] = array_key_exists('introAmt', $b) ? $b['introAmt'] : (isset($v0['intro']) ? $v0['intro']['amount'] / 100 : null);
    if ($in['introN'] <= 0) { $in['introN'] = 0; $in['introAmt'] = null; }
    foreach ($v0['lines'] as $i => $l) {
        $pr = array_key_exists($i, $P) || array_key_exists((string) $i, $P) ? dlMoney($P[$i] ?? $P[(string) $i]) : (float) $l['price'];
        if ($pr === null || ($pr <= 0 && $l['per'] !== 'once')) return ['error' => 'Type a price for “' . $l['name'] . '”.'];
        if ($l['kind'] === 'pk') $in['pk'][] = ['k' => $l['k'], 'qty' => $l['qty'], 'price' => $pr];
        elseif ($l['kind'] === 'ad') $in['ad'][] = ['k' => $l['k'], 'qty' => $l['qty'], 'price' => $pr, 'waive' => !empty($l['waive'])];
        else $in['cu'][] = ['name' => $l['name'], 'amount' => $pr, 'per' => $l['per']];
    }
    if (isset($v0['excl'])) $in['excl'] = $v0['excl'];   /* 13 Dec 2026: Category exclusivity and the simplified form carry over */
    if (is_array($v0['simple'] ?? null) && count($in['cu']) === 1) { $in['simple'] = $v0['simple']; $in['simple']['amount'] = $in['cu'][0]['amount']; }
    return $in;
}
/** what was already paid, applied to the new version: in order (toward the first payment), or the extra over the first payment carried into
    the next payment(s) (the first payment becomes what was paid; the next ones are lowered; the total stays) */
function dlApplyPaid(array $c, int $paid, string $mode): array {
    $first = (int) $c['totals']['first']; $c['applied'] = ['mode' => $mode, 'paid' => $paid];
    if ($paid <= $first) return $c;
    if ($mode !== 'carry') return ['error' => 'They have paid ' . dlUsd($paid) . ', more than the new first payment of ' . dlUsd($first) . '. Pick “Carry the extra into the next payment”.'];
    if ($paid > (int) $c['totals']['total']) return ['error' => 'They have paid ' . dlUsd($paid) . ', more than the whole new total of ' . dlUsd((int) $c['totals']['total']) . '.'];
    $S = $c['schedule']; $extra = $paid - $first; $left = $extra; $cov = [];
    $S[0]['amount'] = $paid;
    for ($i = 1; $i < count($S) && $left > 0; $i++) { $t = min($left, (int) $S[$i]['amount']); $S[$i]['amount'] -= $t; $left -= $t; $cov[] = ['n' => (int) $S[$i]['n'], 'amount' => $t];
        if ($S[$i]['amount'] <= 0) return ['error' => 'What they paid covers a whole later payment too. Ask Matthew how to set that one up.']; }
    $c['schedule'] = $S; $c['totals']['first'] = $paid; $c['applied'] += ['carry' => $extra, 'covered' => $cov];
    if (!empty($c['deposit'])) $c['depositAmt'] = min((int) $c['depositAmt'], $paid);
    return $c;
}
/** the short line the signing page and the history show ("term changed to 6 months; $1,000 per payment") */
function dlTermsLine(array $v0, array $c): string {
    $o = [];
    if ((int) $c['months'] !== (int) $v0['months']) $o[] = 'term changed to ' . (int) $c['months'] . ' month' . ((int) $c['months'] === 1 ? '' : 's');
    $pp = fn(array $v) => $v['plan'] === 'full' ? (int) $v['totals']['total'] : (int) $v['totals']['period'];
    if ($pp($c) !== $pp($v0)) $o[] = $c['plan'] === 'full' ? 'the price is now ' . dlUsd($pp($c)) : ($o ? '' : 'price changed to ') . dlUsd($pp($c)) . ($c['plan'] === 'quarterly' ? ' per quarter' : ' per payment');
    if ((string) $c['start'] !== (string) $v0['start']) $o[] = 'start changed to ' . date('F j, Y', (int) strtotime((string) $c['start']));
    if (!empty($c['applied']['carry'])) { $nx = (array) ($c['applied']['covered'] ?? []);
        $o[] = 'the ' . dlUsd((int) $c['applied']['paid']) . ' already paid covers the first payment' . ($nx ? ' and ' . dlUsd((int) $nx[0]['amount']) . ' of the ' . ((int) $nx[0]['n'] === 2 ? 'second' : 'next') : '')
            . (isset($c['schedule'][1]) ? ', so the next payment is ' . dlUsd((int) $c['schedule'][1]['amount']) : ''); }
    if (!$o && (int) $c['totals']['total'] !== (int) $v0['totals']['total']) $o[] = 'the total is now ' . dlUsd((int) $c['totals']['total']);
    return implode('; ', array_filter($o));
}
function dlTerms(array $b, string $me, string $role): array {
    $did = (string) ($b['did'] ?? ''); $D0 = dlAll()[$did] ?? null; if (!$D0 || !empty($D0['off'])) return ['error' => 'No such proposal.', 'code' => 404];
    if (dlCustom($D0)) return ['error' => 'This proposal has an agreement of its own: its words are set from the server, not by Change terms.', 'code' => 409];   /* 11 Dec 2026 */
    $why = clean($b['why'] ?? '', 300); if (mb_strlen($why) < 3) return ['error' => 'Say why, and who asked (for example: Client asked for 6 months).'];
    $v0 = dlLast($D0); if (array_key_exists('v', $b) && (int) $b['v'] !== (int) $v0['v']) return ['error' => 'The proposal changed since this was opened (now version ' . $v0['v'] . '). Look at it again.', 'code' => 409];
    $R = recs('sponsor')[$D0['id']] ?? null; if (!$R || !empty($R['off'])) return ['error' => 'That company is off the desk.', 'code' => 404];
    $in = dlTermsIn($v0, $b); if (isset($in['error'])) return $in;
    $c = dlCalc($in, dlConf(), settingOf('sponsor', 'packages', [])); if (isset($c['error'])) return $c;
    $mode = ($b['apply'] ?? 'order') === 'carry' ? 'carry' : 'order';
    $c = dlApplyPaid($c, dlPaidSum($D0), $mode); if (isset($c['error'])) return $c;
    $same = (int) $c['months'] === (int) $v0['months'] && (string) $c['start'] === (string) $v0['start'] && array_column($c['schedule'], 'amount') === array_map('intval', array_column($v0['schedule'], 'amount'));
    if ($same) return ['error' => 'Nothing changed: the price, the months and the start are what they were.'];
    $line = dlTermsLine($v0, $c); if ($line === '') $line = 'the payments changed';
    $res = dlLock(function () use ($b, $me, $role, $did, $c, $v0, $why, $line, $mode) {
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
        if ((int) dlLast($D)['v'] !== (int) $v0['v']) return ['error' => 'The proposal changed meanwhile. Look at it again.', 'code' => 409];
        $now = time(); $v = count($D['versions']) + 1; $go = defined('DESK_GO') ? ['go' => DESK_GO, 'via' => defined('DESK_VIA') ? DESK_VIA : ''] : [];
        $appr = null; if ($c['below']) $appr = prAll($me, $role) && !defined('DESK_VIA') ? ['state' => 'ok', 'by' => $me, 'at' => $now, 'why' => 'Changed by ' . ($role === 'admin' ? 'an admin' : $me)] : ['state' => 'wait', 'at' => $now];
        $chg = ['why' => $why, 'line' => $line, 'apply' => $mode, 'paid' => (int) ($c['applied']['paid'] ?? 0), 'from' => ['v' => (int) $v0['v'], 'months' => (int) $v0['months'], 'start' => (string) $v0['start'],
            'period' => (int) $v0['totals']['period'], 'total' => (int) $v0['totals']['total'], 'first' => (int) $v0['totals']['first']]] + $go;
        $ver = ['v' => $v, 'by' => $me, 'at' => $now, 'to' => (string) ($v0['to'] ?? ''), 'note' => 'Terms changed: ' . $why, 'pid' => bin2hex(random_bytes(5)), 'appr' => $appr, 'change' => $chg] + $c;
        $D['versions'][] = $ver; $D['at'] = $now; $notes = [];
        /* a signed proposal: the signature stays on record; the new version is signed again */
        if (!empty($D['signed'])) { $D['signedWas'][] = $D['signed'] + ['replacedAt' => $now, 'byV' => $v, 'why' => $why]; unset($D['signed']); $chg['resign'] = 1; $notes[] = 'resign';
            if (!empty($D['ach']) && empty($D['ach']['stop'])) { $D['ach']['stop'] = ['at' => $now, 'by' => $me, 'why' => 'the terms changed (version ' . $v . '); they set autopay up again once they sign the new version', 'terms' => $v]; $D['ach']['on'] = false; $notes[] = 'ach'; } }
        /* the first payment is in once what was paid reaches the new first payment */
        $paid = dlPaidSum($D);
        if ($paid >= (int) $c['totals']['first'] && $paid > 0) { if (empty($D['pay']['paid'])) $D['pay']['paid'] = $now; } elseif (isset($D['pay']['paid'])) unset($D['pay']['paid']);
        /* QuickBooks invoices made for the old terms: flagged, never changed from here */
        $qb = []; if (!empty($D['pay']['inv']) && empty($D['pay']['paid'])) $qb[] = 'the first-payment invoice ' . qbDocOf((string) ($D['pay']['doc'] ?? ''));
        if (!empty($D['pay']['rest']['ok']) && empty($D['pay']['rest']['stopped']) && in_array((string) ($D['pay']['rest']['kind'] ?? ''), ['recurring', 'invoice'], true)) $qb[] = (($D['pay']['rest']['kind'] ?? '') === 'recurring' ? 'the repeating invoice' : 'the balance invoice');
        if (!empty($D['dpay']['inv']) && empty($D['dpay']['paid'])) $qb[] = 'the deposit invoice ' . qbDocOf((string) ($D['dpay']['doc'] ?? ''));
        if ($qb) { $D['qbStale'] = ['v' => $v, 'at' => $now, 'what' => $qb]; $notes[] = 'qb'; }
        $D['versions'][count($D['versions']) - 1]['change'] = $chg; $ver['change'] = $chg;
        /* the agreement links */
        $A = function_exists('ctAll') ? ctAll() : null; $kept = []; $closed = 0;
        if ($A !== null) foreach ($A['c'] as $k => $ct) {
            if (($ct['did'] ?? '') !== $did) continue; $st = ctState($ct);
            if ($st === 'sent') {
                $A['c'][$k]['vhist'][] = ['v' => (int) $ct['v'], 'text' => (string) ($ct['text'] ?? ''), 'views' => (array) ($ct['views'] ?? []), 'replaced' => $now, 'by' => $me, 'why' => $why, 'line' => $line];
                $A['c'][$k]['v'] = $v; $A['c'][$k]['views'] = []; $A['c'][$k]['updated'] = ['at' => $now, 'by' => $me, 'v' => $v, 'line' => $line, 'why' => $why] + $go;
                $A['c'][$k]['text'] = ctMerge((string) ctTpl($A, (int) $ct['tv'])['text'], ctVals($D, $ver, (array) ($ct['fields'] ?? []), ctConf($A), $now, $A['c'][$k]));
                $kept[] = $k;
            } elseif ($st === 'countersign') { $A['c'][$k]['state'] = 'void'; $A['c'][$k]['void'] = ['by' => $me, 'at' => $now, 'why' => 'they signed the old terms; the terms changed (version ' . $v . '), so a new link is needed']; $closed++; }
            elseif ($st === 'signed') { $A['c'][$k]['superseded'] = ['v' => $v, 'at' => $now, 'by' => $me, 'why' => $why]; $closed++; }
        }
        $all['deals'][$did] = $D; if (!dlW('deals.json', $all)) return ['error' => 'The change could not be saved.', 'code' => 500];
        if ($A !== null && ($kept || $closed) && !ctSave($A)) return ['error' => 'The proposal changed, but the agreement link was not updated. Tell Matthew.', 'code' => 500];
        dlLog(['t' => 'terms', 'did' => $did, 'v' => $v, 'from' => (int) $v0['v'], 'by' => $me, 'why' => $why, 'line' => $line, 'total' => $c['totals']['total'], 'apply' => $mode, 'kept' => $kept, 'closed' => $closed, 'below' => $c['below']] + $go);
        return ['ok' => true, 'did' => $did, 'v' => $v, 'pid' => $ver['pid'], 'wait' => $appr && $appr['state'] === 'wait', 'line' => $line, 'kept' => count($kept), 'cids' => $kept, 'closed' => $closed, 'notes' => $notes, 'ver' => $ver, 'qb' => $qb];
    });
    if (empty($res['ok'])) return $res;
    $ver = $res['ver']; unset($res['ver']); $id = (string) $D0['id'];
    /* the proposal row and the stage, as a save does (the Proposals list, Proposal sent, the counts) */
    withLock(function () use ($id, $ver, $res, $me, $R, $why) {
        $now = time(); $rows = [['t' => 'proposal', 'pid' => $ver['pid'], 'id' => $id, 'lead' => $id, 'company' => $R['name'], 'to' => $ver['to'], 'lines' => dlLegacyLines($ver),
            'total' => (int) round($ver['totals']['total'] / 100), 'note' => 'Terms changed: ' . $why, 'did' => $res['did'], 'v' => $ver['v'], 'months' => $ver['months'], 'by' => $me, 'at' => $now]];
        $to = forwardTo('sponsor', (string) recs('sponsor')[$id]['stage'], 'proposal'); if ($to !== '') $rows[] = rowStage('sponsor', $id, $to, $me, $now);
        commit('sponsor', $rows);
    });
    if ($res['wait']) { try { alPush(IN_OWNER, 'Needs your OK: ' . $R['name'] . ' terms changed (v' . $ver['v'] . ', ' . dlUsd($ver['totals']['total']) . ') below the floor on ' . implode(', ', $ver['below']) . '. From ' . $me . '.', './#card/sponsor/' . $id, 'peakdesk-deal-' . $res['did']); } catch (Throwable $e) { error_log('peak desk terms alert: ' . $e->getMessage()); } }
    if (array_intersect($res['notes'], ['ach', 'qb'])) { try { alPush(IN_OWNER, $R['name'] . ': terms changed (v' . $ver['v'] . '). ' . (in_array('ach', $res['notes'], true) ? 'Autopay for the old payments was stopped. ' : '') . ($res['qb'] ? 'In QuickBooks, change ' . implode(', ', $res['qb']) . ' by hand.' : ''), './#card/sponsor/' . $id, 'peakdesk-terms-' . $res['did']); } catch (Throwable $e) { error_log('peak desk terms alert: ' . $e->getMessage()); } }
    /* "Email them the updated agreement" (off unless ticked): the same link with a short note, or a new link when none is open */
    $res['mail'] = null;
    if (!empty($b['email'])) {
        if ($res['wait']) $res['mail'] = ['ok' => false, 'why' => 'Not emailed: the new price waits for Matthew’s OK.'];
        elseif ($res['kept']) $res['mail'] = ctTermsMail($res['cids'][0], $D0, $R, $me);
        elseif (function_exists('ctSend')) { $A = ctAll(); $f = []; foreach ($A['c'] as $ct) if (($ct['did'] ?? '') === $did && (!$f || $ct['at'] > $f['at'])) $f = $ct; $F = (array) ($f['signed']['fields'] ?? $f['fields'] ?? []);
            if (!$F && function_exists('acFields')) $F = acFields(dlAll()[$did], $R);
            $x = ctSend(['did' => $did, 'v' => $ver['v'], 'fields' => $F], $me); $res['mail'] = !empty($x['ok']) ? ['ok' => true, 'state' => (string) ($x['state'] ?? ''), 'to' => (string) ($x['to'] ?? ''), 'newLink' => 1, 'cid' => (string) $x['cid']] : ['ok' => false, 'why' => (string) ($x['error'] ?? 'It did not send.')]; }
    }
    unset($res['cids'], $res['notes']);
    return $res;
}
function dlApprove(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $all = dlJ('deals.json', ['deals' => []]); $did = (string) ($b['did'] ?? ''); $D = $all['deals'][$did] ?? null; if (!$D) return ['error' => 'No such proposal.', 'code' => 404];
        $i = count($D['versions']) - 1; if ((int) ($b['v'] ?? 0) !== $D['versions'][$i]['v']) return ['error' => 'There is a newer version of this proposal. Look at that one.', 'code' => 409];
        if (empty($D['versions'][$i]['appr'])) return ['error' => 'This version needs no OK.', 'code' => 409];
        if (!empty($D['signed'])) return ['error' => 'That proposal is already signed.', 'code' => 409];
        $okd = !empty($b['ok']); $D['versions'][$i]['appr'] = ['state' => $okd ? 'ok' : 'no', 'by' => $me, 'at' => time(), 'why' => clean($b['why'] ?? '', 300)];
        $all['deals'][$did] = $D; if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => $okd ? 'approve' : 'decline', 'did' => $did, 'v' => $D['versions'][$i]['v'], 'by' => $me]);
        return ['ok' => true];
    });
}
function dlRemove(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $all = dlJ('deals.json', ['deals' => []]); $did = (string) ($b['did'] ?? ''); $D = $all['deals'][$did] ?? null; if (!$D) return ['error' => 'No such proposal.', 'code' => 404];
        if (!empty($D['signed'])) return ['error' => 'A signed proposal stays.', 'code' => 409];
        if (dlMoneyIn($D) && empty($b['back']) && !defined('DESK_GO')) return ['error' => 'A proposal with a payment on it stays.', 'code' => 409];   /* 4 Dec night: except on Matthew's own words through J.A.R.V.I.S. (his test proposals); hidden, never deleted */
        $D['off'] = empty($b['back']) ? ['by' => $me, 'at' => time()] + (defined('DESK_GO') ? ['go' => DESK_GO, 'via' => defined('DESK_VIA') ? DESK_VIA : ''] : []) : null; if (!$D['off']) unset($D['off']);
        $all['deals'][$did] = $D; dlW('deals.json', $all); dlLog(['t' => empty($b['back']) ? 'remove' : 'back', 'did' => $did, 'by' => $me] + (defined('DESK_GO') ? ['via' => defined('DESK_VIA') ? DESK_VIA : '', 'go' => DESK_GO] : [])); return ['ok' => true];
    });
}

/* ---- signing ---- */
function dlSign(array $b, string $me): array {
    if (dlCustom(dlAll()[(string) ($b['did'] ?? '')] ?? null)) return ['error' => 'This proposal has an agreement of its own: it is signed online (Send to sign), not on the tablet.', 'code' => 409];   /* 11 Dec 2026 */
    { $D0 = dlAll()[(string) ($b['did'] ?? '')] ?? null; if ($D0 && function_exists('cfFlow') && cfFlow($D0) === 'new') return ['error' => 'This proposal closes in person: sign the short form in its In person steps. The full agreement goes out to sign online after.', 'code' => 409]; }   /* 13 Dec 2026 (Matthew: Show the sponsor bypassed the deposit) */
    $conf = dlConf(); if ($conf['placeholder']) return ['error' => 'The agreement terms are still the placeholder. An admin puts Peak’s wording in More, Proposals before anyone signs.', 'code' => 409];
    $name = clean($b['name'] ?? '', 100); $title = clean($b['title'] ?? '', 100); $email = strtolower(clean($b['email'] ?? '', 160));
    if ($name === '') return ['error' => 'Type the signer’s name.']; if ($title === '') return ['error' => 'Type the signer’s title.'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return ['error' => 'Type the signer’s email.'];
    if (empty($b['agree'])) return ['error' => 'Tick that they agree to the terms.'];
    $sig = (string) ($b['sig'] ?? ''); if (!preg_match('#^data:image/png;base64,([A-Za-z0-9+/=]+)$#', $sig, $m)) return ['error' => 'Sign in the box first.'];
    $png = (string) base64_decode($m[1], true);
    if (strlen($png) < 200 || strlen($png) > 600000 || substr($png, 0, 8) !== "\x89PNG\r\n\x1a\n" || substr($png, 12, 4) !== 'IHDR') return ['error' => 'That signature did not come through. Clear it and sign again.'];
    $wd = unpack('N', substr($png, 16, 4))[1]; $ht = unpack('N', substr($png, 20, 4))[1]; if ($wd < 100 || $ht < 40 || $wd > 4000 || $ht > 3000) return ['error' => 'That signature did not come through. Clear it and sign again.'];
    $res = dlLock(function () use ($b, $me, $name, $title, $email, $png, $conf) {
        $all = dlJ('deals.json', ['deals' => []]); $did = (string) ($b['did'] ?? ''); $D = $all['deals'][$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
        if (!empty($D['signed'])) return ['error' => 'This proposal is already signed.', 'code' => 409];
        $ver = dlLast($D); if ((int) ($b['v'] ?? 0) !== $ver['v']) return ['error' => 'The proposal changed since this was opened (now version ' . $ver['v'] . '). Show them the new one.', 'code' => 409];
        if (!empty($ver['appr']) && $ver['appr']['state'] !== 'ok') return ['error' => $ver['appr']['state'] === 'no' ? 'An admin declined this price. Change the proposal first.' : 'This proposal needs an admin’s OK (a price under the floor) before it can be signed.', 'code' => 409];
        if (!empty($b['th']) && (string) $b['th'] !== substr(hash('sha256', $conf['terms']), 0, 16)) return ['error' => 'The agreement terms changed while this was open. Show them the new terms.', 'code' => 409];
        $f = 'sig-' . $did . '.png'; $t = dlDir() . '/' . $f . '.tmp'; if (file_put_contents($t, $png) === false) return ['error' => 'The signature could not be saved.', 'code' => 500];
        @chmod($t, 0600); rename($t, dlDir() . '/' . $f);
        $now = time();
        $D['signed'] = ['v' => $ver['v'], 'name' => $name, 'title' => $title, 'email' => $email, 'at' => $now, 'peakBy' => $me, 'terms' => $conf['terms'], 'th' => substr(hash('sha256', $conf['terms']), 0, 16),
            'sig' => $f, 'ip' => (string) ($_SERVER['REMOTE_ADDR'] ?? ''), 'ua' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300), 'device' => dlDevice()];   /* Traverse's privacy policy, "Signing an agreement online": the name as signed, the time, the IP address and the device (browser and kind) */
        $D['at'] = $now; $all['deals'][$did] = $D;
        if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        @file_put_contents(dlDir() . '/copy-' . $did . '.html', dlCopyHtml($D, true)); @chmod(dlDir() . '/copy-' . $did . '.html', 0600);
        dlLog(['t' => 'sign', 'did' => $did, 'v' => $ver['v'], 'by' => $me, 'signer' => $name, 'email' => $email]);
        return ['ok' => true, 'D' => $D];
    });
    if (empty($res['ok'])) return $res;
    $D = $res['D']; dlSignedCard($D, $me);
    dlAfterSign($D['did'], $me);   /* 3 Dec: the rest of the first payment (Close this sponsor, step 4) */
    return ['ok' => true, 'did' => $D['did']];
}
/** a signed deal onto its card (the tablet's signing, and since 2026-11-30 a contract signed online): what they bought, Signed, the seller owns it */
function dlSignedCard(array $D, string $me): void {
    $ver = dlLast($D); foreach ($D['versions'] as $x) if ($x['v'] === (int) $D['signed']['v']) $ver = $x; $id = (string) $D['id']; $S = $D['signed'];
    withLock(function () use ($D, $ver, $id, $me, $S) {
        $R = recs('sponsor')[$id] ?? null; if (!$R) return; $now = time();
        $sg = ['lines' => dlLegacyLines($ver), 'total' => (int) round($ver['totals']['perYear'] / 100), 'start' => $ver['start'], 'months' => $ver['months'], 'who' => $S['name'] . ', ' . $S['title'],
            'note' => (!empty($S['paper']) ? 'Signed on paper (contract ' . $S['cid'] . ', ' : (!empty($S['online']) ? 'Signed online (contract ' . $S['cid'] . ', ' : 'Signed on the desk (')) . 'deal version ' . $ver['v'] . ', ' . DL_PLANS[$ver['plan']] . ').', 'did' => $D['did']];
        $rows = [['t' => 'signed', 'id' => $id, 'signed' => $sg, 'by' => $me, 'at' => $now]];
        if ($R['stage'] !== 'signed') $rows[] = rowStage('sponsor', $id, 'signed', $me, $now);
        if (in_array($me, owners('sponsor'), true) && ownerOpen((string) $R['owner'])) $rows[] = rowOwner('sponsor', $id, $me, $me, $now);
        commit('sponsor', $rows);
    });
}
/** the kind of device and its browser, from the browser's own description (as the field app's rounds.php; an iPad on Safari says Mac) */
function dlDevice(): string {
    $ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
    $k = stripos($ua, 'iPad') !== false ? 'iPad' : (stripos($ua, 'iPhone') !== false ? 'iPhone' : (stripos($ua, 'Android') !== false ? (stripos($ua, 'Mobile') !== false ? 'Android phone' : 'Android tablet')
        : (stripos($ua, 'CrOS') !== false ? 'Chromebook' : (stripos($ua, 'Macintosh') !== false ? 'Mac or iPad' : (stripos($ua, 'Windows') !== false ? 'Windows computer' : 'Computer')))));
    $b = 'a browser'; foreach (['Edg/' => 'Edge', 'OPR/' => 'Opera', 'Firefox/' => 'Firefox', 'CriOS' => 'Chrome', 'Chrome/' => 'Chrome', 'Safari/' => 'Safari'] as $n => $v) if (strpos($ua, $n) !== false) { $b = $v; break; }
    return $k . ', ' . $b;
}
function dlSigPng(string $did): void {
    $D = dlAll()[$did] ?? null; $f = $D && !empty($D['signed']['sig']) ? dlDir() . '/' . $D['signed']['sig'] : '';
    if ($f === '' || !is_file($f)) fail('No signature.', 404);
    header('Content-Type: image/png'); header('Cache-Control: private, no-store'); header('Content-Length: ' . filesize($f)); readfile($f); exit;
}
/** the sponsor's copy link: signed with the deals key; works without a desk sign-in, only for that deal */
function dlCopyTok(array $D): string { return substr(hash_hmac('sha256', 'copy|' . $D['did'] . '|' . (int) ($D['signed']['at'] ?? 0), dlKey()), 0, 32); }
function dlCopyUrl(array $D): string { return DESK_URL . 'api/desk.php?action=dealcopy&d=' . $D['did'] . '&token=' . dlCopyTok($D); }
function dlCopyServe(string $did, string $tok): void {
    $D = dlAll()[$did] ?? null; header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: private, no-store'); header('X-Robots-Tag: noindex');
    if (!$D || empty($D['signed']) || !hash_equals(dlCopyTok($D), $tok)) { http_response_code(404); echo '<!DOCTYPE html><meta charset="utf-8"><title>Not found</title><p>Not found.</p>'; exit; }
    $f = dlDir() . '/copy-' . $did . '.html'; echo is_file($f) ? (string) file_get_contents($f) : dlCopyHtml($D, true); exit;
}
/** the signed agreement as one page (kept as copy-<deal>.html at signing; what the sponsor's link shows; prints to PDF) */
function dlCopyHtml(array $D, bool $withSig): string {
    $h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); $v = null; foreach ($D['versions'] as $x) if ($x['v'] === $D['signed']['v']) $v = $x; $v = $v ?? dlLast($D);
    $S = $D['signed']; $img = '';
    if ($withSig && !empty($S['sig']) && is_file(dlDir() . '/' . $S['sig'])) $img = '<img alt="Signature" src="data:image/png;base64,' . base64_encode((string) file_get_contents(dlDir() . '/' . $S['sig'])) . '" style="max-width:340px;max-height:130px;display:block">';
    $rows = ''; foreach ($v['lines'] as $l) $rows .= '<tr><td>' . $h(($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name']) . '</td><td class="n">' . $h(dlPerText($l)) . '</td><td class="n">' . dlUsd((int) $l['value']) . '</td></tr>';
    $sc = ''; foreach ($v['schedule'] as $p) $sc .= '<tr><td>' . ($p['date'] === '' ? 'First payment' : $h(date('M j, Y', strtotime($p['date'])))) . '</td><td class="n">' . dlUsd((int) $p['amount']) . '</td></tr>';
    $when = date('F j, Y \a\t g:i a', (int) $S['at']) . ' (Colorado time)';
    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . $h($D['company']) . ': Peak Pickleball sponsorship agreement</title>'
        . '<style>body{font:15px/1.5 Arial,Helvetica,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 18px}h1{font-size:24px;margin:4px 0}h2{font-size:16px;margin:22px 0 6px;border-bottom:2px solid #1e7a3c;padding-bottom:3px}'
        . '.k{color:#1e7a3c;font-weight:700;letter-spacing:.06em;text-transform:uppercase;font-size:12px}table{width:100%;border-collapse:collapse}td,th{padding:6px 4px;border-bottom:1px solid #ddd;text-align:left}.n{text-align:right;white-space:nowrap}'
        . '.tot td{font-weight:700;border-top:2px solid #111}.terms{white-space:pre-wrap;font-size:13px;border:1px solid #ccc;padding:10px;border-radius:6px}.sig{border:1px solid #ccc;border-radius:6px;padding:10px;margin-top:8px}small{color:#555}@media print{body{margin:0}}</style></head><body>'
        . '<div class="k">Peak Pickleball · sponsorship agreement</div><h1>' . $h($D['company']) . '</h1>'
        . '<p class="dt" style="margin:2px 0 6px"><b>Date signed: ' . $h(date('F j, Y', (int) $S['at'])) . '</b>' . (!empty($S['counter']['at']) && date('F j, Y', (int) $S['counter']['at']) !== date('F j, Y', (int) $S['at']) ? ' · <b>Countersigned: ' . $h(date('F j, Y', (int) $S['counter']['at'])) . '</b>' : '') . '</p>'   /* 16 Dec 2026: the date at the top */
        . '<p><small>Deal version ' . (int) $v['v'] . ' · term ' . (int) $v['months'] . ' months from ' . $h(date('M j, Y', strtotime($v['start']))) . ' · ' . $h(DL_PLANS[$v['plan']]) . '</small></p>'
        . '<h2>What is included</h2><table><tr><th>What</th><th class="n">Price</th><th class="n">Over the term</th></tr>' . $rows
        . '<tr class="tot"><td>Total</td><td></td><td class="n">' . dlUsd((int) $v['totals']['total']) . '</td></tr></table>'
        . '<p>' . dlUsd((int) $v['totals']['perYear']) . ' a year · ' . dlUsd((int) $v['totals']['perMonth']) . ' a month' . ($v['totals']['once'] ? ' · ' . dlUsd((int) $v['totals']['once']) . ' one-time' : '') . '</p>'
        . '<h2>Payments</h2><table>' . $sc . '</table><h2>Terms</h2><div class="terms">' . $h($S['terms']) . '</div>'
        . '<h2>Signed</h2><div class="sig">' . $img . '<div><b>' . $h($S['name']) . '</b>, ' . $h($S['title']) . ' · ' . $h($S['email']) . '</div><div><small>Signed ' . $h($when) . ' for ' . $h($D['company'])
        . '. Peak Pickleball: ' . $h($S['peakBy']) . '.' . (!empty($S['device']) ? ' Signed on: ' . $h($S['device']) . ', IP address ' . $h($S['ip'] ?? '') . '.' : '') . ' Reference ' . $h($D['did']) . '-v' . (int) $v['v'] . '.</small></div></div></body></html>';
}
function dlPerText(array $l): string { $p = '$' . number_format((float) $l['price'], fmod((float) $l['price'], 1.0) ? 2 : 0); return $l['per'] === 'once' ? $p . ' once' : $p . ' a ' . $l['per'] . (!empty($l['setup']) && empty($l['waive']) ? ' + $' . number_format((float) $l['setup']) . ' set-up' : ''); }
/** Send the signed copy (only on the tap): a desk email from Peak Partnerships to the signer, with the copy's link */
function dlMail(array $b, string $me): array {
    $D = dlAll()[(string) ($b['did'] ?? '')] ?? null; if (!$D || empty($D['signed'])) return ['error' => 'No signed proposal.', 'code' => 404];
    $R = recs('sponsor')[$D['id']] ?? null; if (!$R) return ['error' => 'No such company.', 'code' => 404];
    $v = dlLast($D); $S = $D['signed']; $to = strtolower(clean($b['to'] ?? $S['email'], 160));
    $text = 'Hi ' . explode(' ', $S['name'])[0] . ",\n\nThank you for sponsoring Peak Pickleball. Here is your signed agreement for your records:\n" . dlCopyUrl($D)
        . "\n\nTotal: " . dlUsd((int) $v['totals']['total']) . ' over ' . $v['months'] . " months.\nSigned " . date('M j, Y g:i a', (int) $S['at']) . ' by ' . $S['name'] . ".\n\nThanks,";
    $x = dmSend('sponsor', $R, ['to' => $to, 'name' => $S['name'], 'subject' => 'Your Peak Pickleball sponsorship agreement', 'text' => $text], $me);
    if (empty($x['ok'])) return ['error' => (string) ($x['error'] ?? 'It did not send.')];
    dlLock(function () use ($D, $me, $to, $x) { $all = dlJ('deals.json', ['deals' => []]); $all['deals'][$D['did']]['mailed'][] = ['to' => $to, 'by' => $me, 'at' => time(), 'state' => (string) ($x['state'] ?? '')]; dlW('deals.json', $all); });
    return ['ok' => true] + $x;
}

/* ---- payments outside QuickBooks (a QuickBooks invoice paid by hand, a check, a card at the front desk, a bank transfer): typed in by a
   seller or admin, with the day it came in. Since 1 Dec 2026 a proposal doesn't need signing first (the close order). ---- */
const DL_HOW = ['qbinv' => 'QuickBooks invoice', 'check' => 'check', 'card' => 'card at the front desk', 'transfer' => 'bank transfer', 'cash' => 'cash', 'other' => 'other', 'qbo' => 'QuickBooks online payment'];
/** a payment recorded or an invoice made: the proposal is fixed from then on */
function dlMoneyIn(array $D): bool { return !empty($D['pays']) || !empty($D['pay']['inv']) || !empty($D['pay']['paid']) || !empty($D['dpay']['inv']); }
/** '' when money can be taken on this proposal, else why not */
function dlPayBlock(array $D): string {
    if (!empty($D['off'])) return 'That proposal was removed.';
    if (!empty($D['signed'])) return '';
    $a = dlLast($D)['appr'] ?? null;
    if ($a && $a['state'] === 'wait') return 'This proposal needs Matthew’s OK on the price before payment is taken.';
    if ($a && $a['state'] === 'no') return 'Matthew declined this price. Change the proposal first.';
    return '';
}
/** who the money emails go to: the signer once signed (the billing email first), else the email the invoice went to, else the card's best contact with an email */
function dlEmailOf(array $D): array {
    if (!empty($D['signed'])) { $S = $D['signed']; return ['email' => strtolower(filter_var((string) ($S['billing'] ?? ''), FILTER_VALIDATE_EMAIL) ? (string) $S['billing'] : (string) $S['email']), 'name' => (string) $S['name']]; }
    if (!empty($D['pay']['email'])) return ['email' => (string) $D['pay']['email'], 'name' => (string) ($D['pay']['name'] ?? '')];
    $R = recs('sponsor')[$D['id']] ?? null; $p = null;
    foreach ($R && function_exists('people') ? people('sponsor', $R) : [] as $x) if (!empty($x['email']) && empty($x['dnc']) && ($x['name'] ?? '') !== 'general inbox') { if (!$p || !empty($x['best'])) $p = $x; if (!empty($x['best'])) break; }
    return ['email' => strtolower((string) ($p['email'] ?? '')), 'name' => (string) ($p['name'] ?? '')];
}
function dlPaid(array $b, string $me): array {
    $r = dlPaidSave($b, $me); if (empty($r['ok'])) return $r;
    $i = (int) $r['i']; unset($r['i']); $did = (string) ($b['did'] ?? '');
    /* 8 Dec 2026: the first payment on an unsigned proposal is its deposit: J.A.R.V.I.S. tells Matthew, the automatic close starts (desk-auto.php) */
    if ($i === 0 && empty(dlAll()[$did]['signed']) && function_exists('acDepositIn')) { try { acDepositIn($did, 'hand', $me); } catch (Throwable $e) { error_log('peak deposit notice: ' . $e->getMessage()); } }
    /* 7 Dec 2026 (Matthew: "add cash/check invoices"): with QuickBooks connected, the payment goes into QuickBooks too (desk-qbo.php
       qbHandPay); the desk's record above is saved whatever QuickBooks says. Through J.A.R.V.I.S. it waits for a tap on the proposal. */
    if (function_exists('qbHandPay') && !empty(qbOut(false)['on']) && in_array((string) (dlAll()[$did]['pays'][$i]['how'] ?? ''), QB_HAND, true)) {
        if (defined('DESK_VIA')) {
            dlLock(function () use ($did, $i) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did]['pays'][$i])) return; $all['deals'][$did]['pays'][$i]['qb'] = ['err' => 'Recorded through J.A.R.V.I.S., so not sent to QuickBooks yet. Tap Retry to send it.', 'at' => time(), 'via' => 1]; dlW('deals.json', $all); });
            $r['qbWhy'] = 'Not sent to QuickBooks (recorded through J.A.R.V.I.S.): a tap on the proposal sends it.';
        } else { try { $q = qbHandPay($did, $i, $me); } catch (Throwable $e) { $q = ['error' => 'QuickBooks: ' . $e->getMessage()]; }
            $r['qb'] = $q['qb'] ?? null; if (empty($q['ok'])) $r['qbWhy'] = (string) ($q['why'] ?? $q['error'] ?? 'QuickBooks did not take it.'); }
    }
    return $r;
}
function dlPaidSave(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $all = dlJ('deals.json', ['deals' => []]); $did = (string) ($b['did'] ?? ''); $D = $all['deals'][$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
        $why = dlPayBlock($D); if ($why !== '') return ['error' => $why, 'code' => 409];
        $a = dlMoney($b['amount'] ?? null); if (!$a) return ['error' => 'Type the amount paid.'];
        $how = isset(DL_HOW[$b['how'] ?? '']) && ($b['how'] ?? '') !== 'qbo' ? (string) $b['how'] : 'check';
        $day = (string) ($b['day'] ?? ''); if ($day === '') $day = date('Y-m-d');
        if (!okDay($day) || $day > date('Y-m-d') || $day < date('Y-m-d', time() - 400 * 86400)) return ['error' => 'Pick the day it was paid (today or before).'];
        $D['pays'][] = ['amount' => (int) round($a * 100), 'how' => $how, 'day' => $day, 'by' => $me, 'at' => time(), 'note' => clean($b['note'] ?? '', 160), 'v' => (int) dlLast($D)['v']];
        dlPaidMark($D); $all['deals'][$did] = $D; if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'paid', 'did' => $did, 'by' => $me, 'amount' => (int) round($a * 100), 'how' => $how, 'day' => $day, 'signed' => !empty($D['signed'])]); return ['ok' => true, 'paid' => !empty($D['pay']['paid']), 'i' => count($D['pays']) - 1];
    });
}
/** Correct the day of a payment already recorded (4 Dec 2026, Matthew: Castle Rock's deposit went in on 3 Dec, recorded as 4 Dec; the payments
    every 28 days count from it). An admin only; the amount never changes; the old day is kept on the payment and in the log. */
function dlPayDayFix(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $all = dlJ('deals.json', ['deals' => []]); $did = (string) ($b['did'] ?? ''); $D = $all['deals'][$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
        $i = (int) ($b['i'] ?? -1); if (!isset($D['pays'][$i])) return ['error' => 'No such payment.', 'code' => 404];
        $day = (string) ($b['day'] ?? ''); if (!okDay($day) || $day > date('Y-m-d') || $day < date('Y-m-d', time() - 400 * 86400)) return ['error' => 'Pick the day it was paid (today or before).'];
        $old = (string) ($D['pays'][$i]['day'] ?? ''); if ($old === $day) return ['ok' => true, 'same' => true];
        $D['pays'][$i]['day'] = $day; $D['pays'][$i]['dayWas'][] = ['day' => $old, 'by' => $me, 'at' => time()] + (defined('DESK_GO') ? ['go' => DESK_GO] : []);
        $all['deals'][$did] = $D; if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'payday', 'did' => $did, 'i' => $i, 'from' => $old, 'to' => $day, 'by' => $me] + (defined('DESK_GO') ? ['via' => defined('DESK_VIA') ? DESK_VIA : '', 'go' => DESK_GO] : [])); return ['ok' => true];
    });
}
/** the first payment is in once what was paid reaches it */
function dlPaidMark(array &$D): void { $v = dlLast($D); $sum = array_sum(array_column($D['pays'] ?? [], 'amount')); $D['pay'] = ($D['pay'] ?? []) + []; if ($sum >= (int) $v['totals']['first'] && empty($D['pay']['paid'])) { $D['pay']['paid'] = time(); } }

/* ---- Close this sponsor (3 Dec 2026, Matthew: "take a deposit -> welcome email goes out -> agreement sent to sign -> once signed, invoice the
   remainder of the first month"). Four steps on the proposal, each unlocked by the one before, each with the day it was done:
   1 the deposit (half the first payment by default; recorded by hand, or a QuickBooks invoice of its own: dpay), 2 the welcome email (one tap
   after a preview, ctDealPost), 3 Send to sign (the usual, with its "Online signing live" gate), 4 the rest of the first payment, invoiced
   by QuickBooks the moment they sign when it is connected (ctAfterFinal / dlAfterSign); else a reminder on the step and an alert to the seller
   and Matthew, and one tap once it has been invoiced by hand (dealrestinv) or Paid another way. ---- */
/** the version a deal closes on: the signed one, else the last */
function dlCloseVer(array $D): array { $v = dlLast($D); if (!empty($D['signed'])) foreach ($D['versions'] as $x) if ($x['v'] === (int) $D['signed']['v']) $v = $x; return $v; }
/** the deposit to take: the proposal's own (3 Dec rule), the whole first payment when it was unticked; proposals from before: half the first payment */
function dlDepTarget(array $v): int {
    $first = (int) $v['totals']['first'];
    if (($v['depOf'] ?? '') === 'first') return !empty($v['deposit']) ? max(1, min($first, (int) $v['depositAmt'])) : $first;
    return max(1, (int) round($first * dlConf()['depositPct'] / 100));
}
/** what of the first payment is in or invoiced already (payments, and a deposit invoice not paid yet) */
function dlHad(array $D): int {
    $dinv = (string) ($D['dpay']['inv'] ?? ''); $had = 0;
    foreach ((array) ($D['pays'] ?? []) as $p) $had += (int) $p['amount'];
    if ($dinv !== '' && empty($D['dpay']['paid'])) $had += (int) $D['dpay']['amount'];
    return $had;
}
/** the rest of the first payment still to invoice */
function dlRestDue(array $D): int { return max(0, (int) dlCloseVer($D)['totals']['first'] - dlHad($D)); }
function dlPayDay(array $p): string { return okDay((string) ($p['day'] ?? '')) ? (string) $p['day'] : date('Y-m-d', (int) $p['at']); }
/** the four steps, as the page draws them: state done | next | wait, and when */
function dlClose(array $D, array $cts, ?array $A = null): array {
    /* 13 Dec 2026, the new close (desk-closeflow.php): step 1 is the in-person step (done once its three bubbles are done or skipped), the
       welcome waits for it; Classic is as before */
    $flow = function_exists('cfFlowWhy') ? cfFlowWhy($D, $A ?? ctAll()) : ['classic', 'setting']; $ipDone = $flow[0] === 'new' && !empty($D['ip']['done']);
    $v = dlCloseVer($D); $first = (int) $v['totals']['first']; $signed = !empty($D['signed']);
    $dep = $flow[0] === 'new' && function_exists('cfDepAmt') ? cfDepAmt($D, $v) : dlDepTarget($v);   /* 13 Dec: on the new close the bubble's amount */
    $P = array_values(array_filter((array) ($D['pays'] ?? []), fn($p) => (int) ($p['amount'] ?? 0) > 0)); $in = array_sum(array_column($P, 'amount'));
    $a = $v['appr'] ?? null; $held = !$signed && $a && $a['state'] !== 'ok';
    $s1 = ['k' => 'deposit', 'amount' => $dep, 'paid' => $in, 'first' => $first];
    if ($P) $s1 += ['state' => 'done', 'at' => (int) $P[0]['at'], 'day' => dlPayDay($P[0])]; elseif (!$ipDone) $s1['state'] = $held ? 'wait' : 'next';
    if (!$P && !empty($D['dpay']['inv'])) $s1['inv'] = ['doc' => qbDocOf((string) ($D['dpay']['doc'] ?? '')), 'amount' => (int) $D['dpay']['amount']];
    $w = $D['post']['welcome'] ?? null; if (!is_array($w) || ($w['state'] ?? '') !== 'sent') { $w = null; foreach ($cts as $c) if (($c['did'] ?? '') === $D['did'] && (($c['post']['welcome']['state'] ?? '') === 'sent')) $w = $c['post']['welcome']; }
    if ($flow[0] === 'new' && !$P && $ipDone) $s1 += ['state' => 'done', 'skip' => 1, 'at' => (int) $D['ip']['done']['at']];
    $s2 = ['k' => 'welcome'] + ($w ? ['state' => 'done', 'at' => (int) $w['at'], 'by' => (string) ($w['by'] ?? ''), 'outside' => !empty($w['outside'])] : ['state' => ($flow[0] === 'new' ? $ipDone : $s1['state'] === 'done') ? 'next' : 'wait']);
    $sent = null; foreach ($cts as $c) { if (($c['did'] ?? '') !== $D['did'] || !empty($c['superseded'])) continue; $st = function_exists('ctState') ? ctState($c) : (string) ($c['state'] ?? ''); if (in_array($st, ['sent', 'countersign', 'signed'], true) && (!$sent || $c['at'] > $sent['at'])) $sent = $c + ['st' => $st]; }
    $s3 = ['k' => 'sign'];
    if ($sent) $s3 += ['state' => 'done', 'at' => (int) $sent['at'], 'to' => (string) $sent['to'], 'by' => (string) $sent['by'], 'ct' => $sent['st']];
    elseif ($signed) $s3 += ['state' => 'done', 'at' => (int) $D['signed']['at'], 'tablet' => 1];
    else $s3['state'] = $s2['state'] === 'done' ? 'next' : 'wait';
    if ($signed) $s3['signedAt'] = (int) $D['signed']['at'];
    $rest = max(0, $first - dlHad($D)); $s4 = ['k' => 'rest', 'amount' => $signed ? $rest : max(0, $first - max($in, $dep))];
    if (!$signed && $flow[0] === 'new') $s4['amount'] = max(0, $first - ($in ?: (!empty($D['dpay']['inv']) ? (int) $D['dpay']['amount'] : ($ipDone ? 0 : $dep))));   /* the deposit taken, invoiced, or skipped */
    if (!$signed) $s4['state'] = 'wait';
    elseif ($rest === 0) { $s4 += ['state' => 'done', 'how' => $first > $in && !empty($D['dpay']['inv']) ? 'qbo' : 'paid', 'at' => $P ? (int) end($P)['at'] : (int) $D['signed']['at']]; if ($P) $s4['day'] = dlPayDay(end($P)); }
    elseif (!empty($D['pay']['inv'])) $s4 += ['state' => 'done', 'how' => 'qbo', 'at' => (int) ($D['pay']['at'] ?? 0), 'doc' => qbDocOf((string) ($D['pay']['doc'] ?? '')), 'invAmt' => (int) ($D['pay']['amount'] ?? 0), 'by' => (string) ($D['pay']['by'] ?? '')];
    elseif (!empty($D['restInv'])) $s4 += ['state' => 'done', 'how' => 'hand', 'at' => (int) $D['restInv']['at'], 'by' => (string) $D['restInv']['by'], 'invAmt' => (int) $D['restInv']['amount']];
    else $s4['state'] = 'next';
    return ['steps' => [$s1, $s2, $s3, $s4], 'done' => $s1['state'] === 'done' && $s2['state'] === 'done' && $s3['state'] === 'done' && $s4['state'] === 'done',
        'flow' => $flow[0], 'flowWhy' => $flow[1], 'ipDone' => $ipDone ? $D['ip']['done'] : null];
}
/** the rest of the first payment, invoiced by hand (QuickBooks not connected): one tap once it has gone from QuickBooks */
function dlRestInv(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $all = dlJ('deals.json', ['deals' => []]); $did = (string) ($b['did'] ?? ''); $D = $all['deals'][$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
        if (empty($D['signed'])) return ['error' => 'The rest is invoiced once they sign.', 'code' => 409];
        $due = dlRestDue($D); if ($due <= 0) return ['error' => 'Nothing is left to invoice on the first payment.', 'code' => 409];
        if (!empty($D['pay']['inv'])) return ['error' => 'QuickBooks invoiced it already.', 'code' => 409];
        if (!empty($D['restInv'])) return ['ok' => true, 'dup' => true];
        $D['restInv'] = ['by' => $me, 'at' => time(), 'amount' => $due, 'note' => clean($b['note'] ?? '', 160)]; $all['deals'][$did] = $D;
        if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'rest-invoiced', 'did' => $did, 'by' => $me, 'amount' => $due]); return ['ok' => true];
    });
}
/** after a deal is final (signed online or on the tablet): the rest of the first payment. QuickBooks connected: its invoice now (unless one is
    made already, as the signed copy's email does); else an alert to the seller and Matthew to invoice it (once per deal). */
function dlAfterSign(string $did, string $seller): void {
    $D = dlAll()[$did] ?? null; if (!$D || empty($D['signed'])) return;
    $due = dlRestDue($D);
    if ($due <= 0) {   /* 15 Dec 2026 (Matthew: "yes fix the full deposit gap"): the deposit covered the whole first payment: no invoice for it again,
                          but the payments after it still go on QuickBooks' repeating invoice, as after a half deposit (qbRestOnly; never twice) */
        if ((int) dlCloseVer($D)['totals']['first'] <= 0 || !empty($D['pay']['inv']) || !empty($D['restInv']) || empty(qbOut(false)['on'])) return;
        $r0 = $D['pay']['rest'] ?? null; if (is_array($r0) && (!empty($r0['ok']) || !empty($r0['ids']) || !empty($r0['inv']))) return;
        $why = '';
        try { $x = qbRestOnly($D, 'automatic'); if (!isset($x['error'])) return; $why = (string) $x['error']; dlLog(['t' => 'rest-auto', 'did' => $did, 'why' => $why]); } catch (Throwable $e) { error_log('peak rest-only invoice: ' . $e->getMessage()); $why = 'it stopped'; }
        try {
            $who = array_values(array_unique(array_filter([$seller, IN_OWNER], fn($n) => $n !== '' && $n !== PE_BY && alReach($n))));
            alertNew('deal-rest:' . $did, 'inbox', 'Set up the repeating invoice: ' . $D['company'] . ' signed with the first payment covered, and QuickBooks did not make the invoices for the payments after it (' . mb_substr($why, 0, 160) . ').', './#card/sponsor/' . $D['id'], $who);
        } catch (Throwable $e) { error_log('peak rest alert: ' . $e->getMessage()); }
        return;
    }
    if (!empty($D['pay']['inv']) || !empty($D['restInv'])) return;
    if (!empty(qbOut(false)['on'])) {
        try { $x = qbTakePay(['did' => $did], 'automatic'); if (!isset($x['error'])) return; dlLog(['t' => 'rest-auto', 'did' => $did, 'why' => (string) $x['error']]); } catch (Throwable $e) { error_log('peak rest invoice: ' . $e->getMessage()); }
    }
    try {
        $who = array_values(array_unique(array_filter([$seller, IN_OWNER], fn($n) => $n !== '' && $n !== PE_BY && alReach($n))));
        alertNew('deal-rest:' . $did, 'inbox', 'Invoice the remaining ' . dlUsd($due) . ': ' . $D['company'] . ' signed' . (empty(qbOut(false)['on']) ? ' (QuickBooks isn’t connected)' : ' (QuickBooks did not make the invoice)') . '.', './#card/sponsor/' . $D['id'], $who);
    } catch (Throwable $e) { error_log('peak rest alert: ' . $e->getMessage()); }
}

/* ---- 5. Matthew's book (his login only; never through J.A.R.V.I.S.; nobody else's rate exists anywhere) ----
   A signed deal is his when the company came through his automatic emails ("Peak email"), Claire's or Bria's outreach for him, or he owns it;
   his tick in or out (mybook.json) wins. 10% of a new deal's value, 5% of a renewal's (a company that had signed before, here or on Peak's own
   tracker): on what was signed and on what has been paid. */
function dlMyBook(): array {
    $tick = dlJ('mybook.json', []); $R = recs('sponsor'); $ms = monthStart(); $out = []; $T = ['signed' => 0, 'paid' => 0, 'cs' => 0, 'cp' => 0, 'mSigned' => 0, 'mPaid' => 0, 'mcs' => 0, 'mcp' => 0];
    $helpers = otHelpers(); $first = [];
    $all = dlAll(); uasort($all, fn($a, $b) => ($a['signed']['at'] ?? PHP_INT_MAX) <=> ($b['signed']['at'] ?? PHP_INT_MAX));
    foreach ($all as $D) {
        if (empty($D['signed'])) continue; $r = $R[$D['id']] ?? []; $why = [];
        if (strcasecmp((string) ($r['owner'] ?? ''), IN_OWNER) === 0) $why[] = 'you own it';
        $auto = false; $cl = false; foreach ($r['touches'] ?? [] as $t) { if (($t['by'] ?? '') === PE_BY) $auto = true; if (!empty($t['for']) || in_array((string) ($t['by'] ?? ''), $helpers, true)) $cl = true; }
        if ($auto) $why[] = 'your automatic email'; if ($cl) $why[] = 'outreach for you';
        $auto = (bool) $why; $in = array_key_exists($D['did'], $tick) ? (bool) $tick[$D['did']] : $auto;
        $renew = isset($first[$D['id']]) || !empty($r['peak']); $first[$D['id']] = 1; $rate = $renew ? DL_MY_REC : DL_MY_NEW;
        $v = null; foreach ($D['versions'] as $x) if ($x['v'] === $D['signed']['v']) $v = $x; $v = $v ?? dlLast($D);
        $sv = (int) $v['totals']['total']; $pays = $D['pays'] ?? []; $paid = array_sum(array_column($pays, 'amount')); $mpaid = array_sum(array_column(array_filter($pays, fn($p) => $p['at'] >= $ms), 'amount'));
        $row = ['did' => $D['did'], 'id' => $D['id'], 'company' => $D['company'], 'signedAt' => (int) $D['signed']['at'], 'value' => $sv, 'paid' => $paid, 'renewal' => $renew, 'rate' => $rate, 'in' => $in, 'auto' => $auto,
            'why' => $why, 'ticked' => array_key_exists($D['did'], $tick), 'onSigned' => (int) round($sv * $rate / 100), 'onPaid' => (int) round($paid * $rate / 100)];
        $out[] = $row; if (!$in) continue;
        $T['signed'] += $sv; $T['paid'] += $paid; $T['cs'] += $row['onSigned']; $T['cp'] += $row['onPaid'];
        if ($row['signedAt'] >= $ms) { $T['mSigned'] += $sv; $T['mcs'] += $row['onSigned']; }
        $T['mPaid'] += $mpaid; $T['mcp'] += (int) round($mpaid * $rate / 100);
    }
    usort($out, fn($a, $b) => $b['signedAt'] <=> $a['signedAt']);
    return ['rates' => ['new' => DL_MY_NEW, 'renewal' => DL_MY_REC], 'deals' => $out, 'totals' => $T, 'monthFrom' => date('Y-m-d', $ms)];
}
function dlMyTick(array $b): array {
    $did = (string) ($b['did'] ?? ''); if (!isset(dlAll()[$did])) return ['error' => 'No such proposal.', 'code' => 404];
    return dlLock(function () use ($did, $b) { $t = dlJ('mybook.json', []); if (($b['in'] ?? null) === null) unset($t[$did]); else $t[$did] = !empty($b['in']); dlW('mybook.json', $t); return ['ok' => true]; });
}

/* ---- the actions (desk.php handleIn sends every deal action here, after the role checks there) ---- */
const DL_SELLER = ['dealsave', 'dealsign', 'dealmail', 'dealpay', 'dealpaycheck', 'dealpaymail', 'dealpaid', 'dealdel', 'dealrestinv', 'dealpayqb', 'dealauto', 'dealctf', 'dealqbinv'];   /* dealqbinv: 14 Dec, the sponsor's QuickBooks invoices (read only) */   /* dealauto, dealctf: 8 Dec (desk-auto.php) */
const DL_ADMIN = ['dealterms', 'dealset', 'dealapprove', 'qboconnect', 'qbodisconnect', 'dealpayday', 'achstop', 'achresume', 'achrecoff', 'dealrecur'];   /* dealrecur: 14 Dec, QuickBooks' repeating invoice for a signed sponsor */
function dlAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (!in_array($ROLE, ['admin', 'seller'], true) && !prMakes($ME, $ROLE)) fail('Deals are for the sellers and admins.', 403);   /* 8 Dec: and whoever may make proposals (Nneka) */
    if ($action === 'dealsig') { dlSigPng((string) ($_GET['did'] ?? $body['did'] ?? '')); }
    if ($action === 'dealcopyhtml') { $D = dlAll()[(string) ($_GET['did'] ?? '')] ?? null; if (!$D || empty($D['signed'])) fail('No signed proposal.', 404); return ['ok' => true, 'html' => dlCopyHtml($D, true), 'url' => dlCopyUrl($D)]; }
    if ($action === 'qboitems') { $x = qbItems(); if (isset($x['error'])) fail($x['error'], 409); return ['ok' => true] + $x; }
    if ($action === 'mybook' || $action === 'mytick') {
        if (!inIsOwner($ME) || defined('DESK_VIA')) fail('Unknown action.', 404);   /* it does not exist for anyone else */
        if ($action === 'mybook') return ['ok' => true, 'mybook' => dlMyBook()];
        if (!$isPost) fail('POST required', 405); $x = dlMyTick($body); if (isset($x['error'])) fail($x['error'], (int) ($x['code'] ?? 400)); return $x + ['mybook' => dlMyBook()];
    }
    if ($ME === 'Claude Check') fail('This account only looks, so nothing is saved.', 403);
    if (!$isPost) fail('POST required', 405);
    /* 7 Dec 2026: ACH autopay's master switch is Matthew's own login, never through J.A.R.V.I.S.; stop, resume and "the repeating invoice is
       gone" are an admin's, and never through J.A.R.V.I.S. either (desk.php refuses them there too) */
    if ($action === 'achswitch') { if (!moreOk($ME, $ROLE) || defined('DESK_VIA')) fail('Only Matthew turns automatic ACH pulls on or off, on his own desk login.', 403);
        $x = achSwitchSet(!empty($body['on']), $ME); if (isset($x['error'])) fail($x['error'], 500); return $x + ['why' => achWhyNot()]; }
    if (in_array($action, ['achstop', 'achresume', 'achrecoff'], true) && defined('DESK_VIA')) fail('Automatic ACH pulls stay with Matthew.', 403);
    /* 11 Dec 2026, late: the Operational Start Date (desk-ach.php achStartSet): Matthew, Tyler or Brandon Long on their own login (Tyler from
       Contracts: ccstart); J.A.R.V.I.S. only as Matthew with his words (php desk.php as, --go); never while seeing someone's desk */
    if ($action === 'dealopstart') { if (defined('DESK_VIEWER')) fail('You are looking through someone else’s eyes: set it from your own sign-in.', 403);
        if (!achStartMay($ME)) fail('Matthew, Tyler or Brandon sets the Operational Start Date.', 403);
        $x = achStartSet((string) ($body['did'] ?? ''), (string) ($body['day'] ?? ''), $ME); if (isset($x['error'])) fail((string) $x['error'], (int) ($x['code'] ?? 400)); return $x; }
    /* 13 Dec 2026: the per-proposal tools (Change terms, approve a price, the pay day, ACH stop/resume/recurring off) for the proposal leads
       too (prAll: Brandon, Scott); the desk-wide proposal settings and QuickBooks stay an admin's */
    if (in_array($action, DL_ADMIN, true) && $ROLE !== 'admin' && !(in_array($action, ['dealterms', 'dealapprove', 'dealpayday', 'achstop', 'achresume', 'achrecoff'], true) && prAll($ME, $ROLE))) fail('Only an admin does that.', 403);
    /* 9 Dec 2026 .8 (Matthew: "only you and i need to be able to change terms"): Change terms is Matthew's own login (moreOk), or J.A.R.V.I.S. as him with his words */
    /* 13 Dec 2026 (Matthew: "Brandon and scott should have full acess to the proposal ... and all functionalities that come with that"): and Brandon and Scott (prAll) */
    if ($action === 'dealterms' && !moreOk($ME, $ROLE) && !($ROLE === 'seller' && in_array($ME, PEAK_LEADS, true) && !defined('DESK_VIA'))) fail('Only Matthew, Brandon or Scott change the terms of a proposal.', 403);
    if (in_array($action, ['qboconnect', 'qbodisconnect', 'dealpayqb', 'dealrecur', 'dealqbinv'], true) && defined('DESK_VIA')) fail('QuickBooks stays with Matthew.', 403);
    if ($action === 'dealrecur' && defined('DESK_VIEWER')) fail('You are looking through someone else’s eyes: do this from your own sign-in.', 403);
    /* 8 Dec 2026 (Matthew): who makes proposals is a per-person setting (prMakes); a proposal someone else made is read only: only its maker,
       Matthew and Brandon (prAll) change it or act on it. Checking whether a deposit is paid (dealpaycheck) is open to everyone who sees it. */
    if ($action === 'dealsave' && !prMakes($ME, $ROLE)) fail('You don’t make proposals on this desk. ' . PR_VIEW_ONLY, 403);
    if (!in_array($action, ['dealpaycheck', 'dealqbinv'], true)) { $did0 = (string) ($body['did'] ?? ''); $D0 = $did0 !== '' ? (dlAll()[$did0] ?? null) : null;
        if ($D0 && !prAll($ME, $ROLE) && !prMaker($D0, $ME)) fail('This proposal is ' . first2((string) ($D0['by'] ?? '')) . '’s: you can see it, not change it.', 403);
        if ($D0 && !prAll($ME, $ROLE) && !prMakes($ME, $ROLE)) fail(PR_VIEW_ONLY, 403); }   /* 8 Dec .3 later: view only, even one they made before */
    $x = match ($action) {
        'dealauto' => acSwitch($body, $ME, $ROLE), 'dealctf' => acFieldsSave($body, $ME, $ROLE),
        'dealsave' => dlSave($body, $ME, $ROLE), 'dealterms' => dlTerms($body, $ME, $ROLE), 'dealapprove' => dlApprove($body, $ME), 'dealsign' => dlSign($body, $ME), 'dealmail' => dlMail($body, $ME), 'dealdel' => dlRemove($body, $ME),
        'dealset' => dlSetSave($body, $ME), 'dealpaid' => dlPaid($body, $ME), 'dealpayqb' => qbHandRetry($body, $ME), 'dealpayday' => dlPayDayFix($body, $ME), 'dealrestinv' => dlRestInv($body, $ME),
        'dealqbinv' => qbDealInvoices((string) ($body['did'] ?? '')), 'dealrecur' => qbDealRecur($body, $ME),
        'dealpay' => qbTakePay($body, $ME), 'dealpaycheck' => qbCheckPaid((string) ($body['did'] ?? ''), $ME, ($body['part'] ?? '') === 'dep'), 'dealpaymail' => qbPayMail($body, $ME),
        'qboconnect' => qbStart($ME), 'qbodisconnect' => qbDisconnect($ME), 'achstop', 'achresume', 'achrecoff' => achAdmin($action, $body, $ME),
        default => ['error' => 'Unknown action.', 'code' => 404] };
    if (isset($x['error'])) fail((string) $x['error'], (int) ($x['code'] ?? 400));
    unset($x['code']); return $x;
}

/* ---- proposals are private (7 Dec 2026, Matthew: "Proposals are private") ----
   Matthew and Brandon (and the admins: Matthew's own login and the read-only check) see every sponsor proposal. The expo account (Nneka) sees
   the Expo leads' quotes, all of them, and no sponsor proposal (it never gets sponsor data at all). Every other seller sees a proposal or a
   quote only on a company they have a hand in: they own it, logged a touch on it, booked or host its tour, or made one of its proposals
   (or set its quote). Enforced here: the data sent (dataOut), the deals and contracts actions by id (prGate: 404 for one that is not theirs),
   and J.A.R.V.I.S. acting as a person (php desk.php as) comes through the same doors. */
const PR_ALL = ['Matthew Sharpe', ...PEAK_LEADS];   /* 8 Dec: Brandon and Scott (desk-store.php PEAK_LEADS) */
const PR_VIEW_ONLY = 'Proposals are view only for you: Matthew, Brandon or a tour giver makes the changes.';
/** 8 Dec 2026 (Matthew): who made this proposal (its first version's maker, or any version's) */
function prMaker(array $D, string $me): bool {
    if ($me === '') return false; if (strcasecmp((string) ($D['by'] ?? ''), $me) === 0) return true;
    foreach ((array) ($D['versions'] ?? []) as $v) if (strcasecmp((string) ($v['by'] ?? ''), $me) === 0) return true;
    return false;
}
function first2(string $n): string { $n = trim($n); return $n === '' ? 'someone else' : explode(' ', $n)[0]; }
/* who makes proposals (8 Dec 2026, Matthew: Lance and Chris Hale no longer; Nneka, on the expo account, now can): a switch per person in
   More (propset, Matthew's own login), kept in prop-makers.json {lower name: true|false}; with nothing set, the sellers and admins do.
   The read-only Claude Check never does. php desk.php propmake "Name" on|off sets it from the server. */
function prMakers(): array { $j = jread('prop-makers.json', []); return is_array($j) ? $j : []; }
function prMakes(string $me, string $role): bool {
    if ($me === 'Claude Check' || in_array($role, ['research', 'outreach', 'apps'], true)) return false;
    /* 9 Dec 2026 (Matthew: Nneka sees and makes proposals "for expo and golf cards", never sponsor ones): the expo account's proposals are the
       Expo leads' quotes (Quote sent, an amount and what for; golf courses are expo cards), which it always had. The sponsor deal builder,
       its deals and contracts are not for it any more (overturns 8 Dec .3, Nneka's sponsor proposals), whatever More's switch says. */
    if ($role === 'expo') return false;
    $k = strtolower(trim($me)); $m = prMakers();
    if (array_key_exists($k, $m)) return (bool) $m[$k];
    /* 8 Dec .3 later (Matthew: "that should be an option for brandon i only or tour givers. As a seller she doesnt need it"): by default
       Matthew (admin), Brandon (PR_ALL) and the tour givers, the hosts set under Booking links (bkConf hosts: sponsor and expo tours);
       every other seller sees proposals read only. Matthew can still switch one person on or off in More › Settings. */
    if ($role === 'admin') return true;
    foreach (PR_ALL as $n) if (strcasecmp(trim($me), $n) === 0) return true;
    return prTourHost($me);
}
/** a tour giver: one of the hosts set under Booking links (a one-word desk name matches the host's first name: "Nneka" is Nneka Smith) */
function prTourHost(string $me): bool {
    $me = strtolower(trim($me)); if ($me === '' || !function_exists('bkConf')) return false;
    foreach ((array) (bkConf()['hosts'] ?? []) as $h) { $n = strtolower(trim((string) ($h['name'] ?? ''))); if ($n === '') continue;
        if ($n === $me || (!str_contains($me, ' ') && explode(' ', $n)[0] === $me)) return true; }
    return false;
}
function prMakersSet(string $name, bool $on): bool { $m = prMakers(); $m[strtolower(trim($name))] = $on; return jwrite('prop-makers.json', $m); }
/** More's list (Matthew's login): each desk person and whether they make proposals */
function prMakersOut(): array {
    $o = []; foreach (jread('accounts.json', ['codes' => []])['codes'] as $a) { $n = (string) ($a['name'] ?? ''); $r = (string) ($a['role'] ?? '');
        if ($n === '' || $n === 'Claude Check' || in_array($r, ['research', 'outreach', 'apps', 'expo'], true) || isset($o[$n])) continue;   /* 9 Dec: expo makes quotes, not sponsor proposals */ $o[$n] = ['name' => $n, 'role' => $r, 'on' => prMakes($n, $r)]; }
    ksort($o); return array_values($o);
}
function prAll(string $me, string $role): bool {
    if ($role === 'admin') return true;
    foreach (PR_ALL as $n) if (strcasecmp(trim($me), $n) === 0) return true;
    return false;
}
/** 9 Dec 2026 (Matthew: Bria and Lance see "ALL proposals read only (status, where each one is, payments)"): setdesk props=all. Seeing
    is all it gives: changing one stays with its maker, Matthew and PR_ALL (dlAction, ctAction), making one with prMakes. */
function prSeeAll(string $me, string $role): bool { return prAll($me, $role) || ($role === 'seller' && function_exists('deskSee') && deskSee($me)['props'] === 'all'); }
/** 9 Dec 2026 (Matthew: Cai "can see (read only) the proposals credited to her"): setdesk props=credited adds the companies whose proposal
    is credited to this person (dlCredit: the name set on it, else who booked the company's latest tour) */
function prCredited(string $me): array {
    static $memo = []; if (isset($memo[$me])) return $memo[$me];
    $TB = []; foreach (toursOf('sponsor') as $t) $TB[(string) ($t['id'] ?? '')][] = $t;
    $o = []; foreach (dlAll() as $D) { $id = (string) ($D['id'] ?? ''); if ($id !== '' && strcasecmp(dlCredit($D, $TB[$id] ?? []), $me) === 0) $o[$id] = 1; }
    if (count($memo) > 8) $memo = [];
    return $memo[$me] = $o;
}
/** the companies this person has a hand in, per list: [w => [id => 1]] (worked out once a request) */
function prHands(string $me): array {
    static $memo = []; if (isset($memo[$me])) return $memo[$me];
    $o = ['sponsor' => [], 'expo' => []];
    foreach (['sponsor', 'expo'] as $w) {
        foreach (recsAll($w) as $id => $R) {
            $id = (string) $id;
            if ((string) ($R['owner'] ?? '') === $me) { $o[$w][$id] = 1; continue; }
            foreach (($R['touches'] ?? []) as $t) if ((string) ($t['by'] ?? '') === $me) { $o[$w][$id] = 1; break; }
            if (isset($o[$w][$id])) continue;
            foreach (($R['hist'] ?? []) as $h) if ((string) ($h['by'] ?? '') === $me && in_array((string) ($h['to'] ?? ''), ['proposal', 'quote', 'booked', 'signed'], true)) { $o[$w][$id] = 1; break; }
        }
        foreach (toursOf($w) as $t) if ((string) ($t['by'] ?? '') === $me || (string) ($t['host'] ?? '') === $me) $o[$w][(string) ($t['lead'] ?? '')] = 1;
        foreach (propsOf($w) as $p) if ((string) ($p['by'] ?? '') === $me) $o[$w][(string) ($p['lead'] ?? $p['id'] ?? '')] = 1;
    }
    foreach (dlAll() as $D) { $mine = (string) ($D['by'] ?? '') === $me; foreach (($D['versions'] ?? []) as $v) if ((string) ($v['by'] ?? '') === $me) $mine = true; if ($mine) $o['sponsor'][(string) $D['id']] = 1; }
    unset($o['sponsor'][''], $o['expo']['']);
    if (count($memo) > 8) $memo = [];
    return $memo[$me] = $o;
}
/** may this person see the proposals (sponsor) or the quote (expo) on this company */
function prSees(string $me, string $role, string $w, string $id): bool {
    if (prAll($me, $role)) return true;
    if ($role === 'expo') return $w === 'expo';   /* 9 Dec: the expo account sees the Expo leads' quotes, never a sponsor proposal */
    if (!in_array($role, ['seller'], true)) return false;
    if (prSeeAll($me, $role)) return true;   /* 9 Dec: Bria, Lance: all, read only */
    if (isset(prHands($me)[$w][$id])) return true;
    return $w === 'sponsor' && function_exists('deskSee') && deskSee($me)['props'] === 'credited' && isset(prCredited($me)[$id]);   /* 9 Dec: Cai */
}
/** the deals and contracts actions that name a proposal (did) or a contract (cid): 404 when it is not this person's to see */
function prGate(string $action, array $body, string $me, string $role): void {
    if (prAll($me, $role)) return;
    /* a new proposal on a company someone else owns, by a seller with no hand in it: theirs to make (else it would open its proposals) */
    if ($action === 'dealsave' && (string) ($body['did'] ?? '') === '' && in_array($role, ['seller', 'expo'], true)) { $R = recs('sponsor')[(string) ($body['id'] ?? '')] ?? null;
        if ($R && !ownerOpen((string) ($R['owner'] ?? '')) && (string) $R['owner'] !== $me && !prSees($me, $role, 'sponsor', (string) $R['id'])) fail($R['owner'] . ' owns ' . $R['name'] . ': they make its proposals (or ask Matthew).', 403); }
    $did = (string) ($body['did'] ?? $_GET['did'] ?? ''); $cid = (string) ($body['cid'] ?? $_GET['cid'] ?? '');
    if ($cid !== '') { $c = function_exists('ctAll') ? (ctAll()['c'][$cid] ?? null) : null; if ($c && !prSees($me, $role, 'sponsor', (string) ($c['id'] ?? ''))) fail('No such contract.', 404); if ($c && $did === '') $did = (string) ($c['did'] ?? ''); }
    if ($did !== '') { $D = dlAll()[$did] ?? null; if ($D && !prSees($me, $role, 'sponsor', (string) ($D['id'] ?? ''))) fail('No such proposal.', 404); }
}
/** a list's data with only the proposals and quotes this person may see */
function prView(array $V, string $w, string $me, string $role): array {
    if (prSeeAll($me, $role) || ($role === 'expo' && $w === 'expo')) return $V;
    $ok = fn($id) => prSees($me, $role, $w, (string) $id);
    if ($w === 'sponsor') {
        foreach (['proposals', 'deals', 'contracts'] as $k) if (isset($V[$k])) $V[$k] = array_values(array_filter($V[$k], fn($p) => $ok($p['lead'] ?? $p['id'] ?? '')));
    } else {
        foreach ($V['recs'] as &$r) if (!$ok($r['id'])) { unset($r['quote']); foreach (($r['hist'] ?? []) as $i => $h) unset($r['hist'][$i]['quote']); }
        unset($r);
    }
    return $V;
}
