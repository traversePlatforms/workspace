<?php
/* My commissions (17 Dec 2026, Matthew: "Add this statement of peak commission artifact to my peak homepage so that I can view it from there and
   make sure it gets updated as things go in"). Matthew's own page (commissions/) and a tile on his own Peak home, kept up to date from what Peak
   actually collects from its sponsors. Schedule C of his agreement with Surge (Surge pays):
   - commission is on money Peak COLLECTS from a sponsor (after refunds), never on contract value;
   - 2% "systems" commission on every sponsorship payment, from NEW sponsors only (17 Dec, Matthew: "the 2% only include new sponsors obtained
     since start of employment"): a sponsor whose first payment to Peak in QuickBooks is before CM_START (14 Aug 2026) never counts;
   - a sponsor that was Matthew's or Claire's lead: 10% of the first payment, then 5% of every later one, INSTEAD of the 2% (never both);
   - 2% and 5% are paid on the last paycheck of the month the money came in; 10% on the paycheck after the payment is received.
   Whose lead: his explicit choice on the page (commissions.json "lead", per sponsor card) wins; with none, the desk's history: Claire added the
   contact his email reached (Claire), or the card became his through the reply/booking rule (a reply to his email, or a tour booked from it:
   desk-store.php deskReplied, book-lib.php bkBook). Matthew decided 17 Dec that none of the five deals landed by then was his or Claire's
   (CM_SEED_OTHER: Other, 2%, until he changes one on the page).
   The money: Peak's QuickBooks Online, READ ONLY (Payments, Sales receipts and Refund receipts since CM_FROM; this file never writes to
   QuickBooks), matched to the sponsors on the desk (deals.json: signed, or with money in; test deals and removed ones left out) by the customer
   the desk used, else by name. A sponsor QuickBooks has nothing for falls back to the desk's own payment records, never both. A Payment that
   sits unapplied in QuickBooks with a same-size payment from the same customer within 14 days is the same money recorded twice: counted once,
   and the doubt shown. QuickBooks is read at most every CM_TTL seconds on page open (or on Refresh), and by the hourly run (php desk.php
   rescan); the home tile only reads that copy (deals/commissions-cache.json), never QuickBooks.
   Who: Matthew's own sign-in only (cmMay). Every other account, See someone's home (X-View-As) and J.A.R.V.I.S. (php desk.php as) get 403
   from the API and no tile; the page itself holds no figures. His choices and received ticks: deals/commissions.json. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const CM_ACTIONS = ['comm', 'commset'];
const CM_OWNER = 'Matthew Sharpe';
const CM_FROM = '2026-11-01';
const CM_START = '2026-08-14';           /* 17 Dec (Matthew: "the 2% only include new sponsors obtained since start of employment"): his start date
                                            (Surge agreement 1.5); a sponsor whose first payment to Peak is before it never counts */            /* the desk's first sponsor deals were made after this */
const CM_REAL_PAY = [];         /* 28 Dec: 10462 taken out (see CM_NOT_MONEY) */
const CM_NOT_MONEY = ['10462'];  /* 28 Dec 2026 (Matthew: "yes change commissions to $1,250 too"): QuickBooks Payments that are not money Peak has, left out
                                     with no doubt note. 10462 is Traveling Tom's 1 Dec $1,250 that bounced; the 7 Dec sales receipt is the real one. This
                                     reverses the 18 Dec CM_REAL_PAY entry. */   /* 18 Dec (Matthew: "Toms payment went through and is still in the system"): QuickBooks Payments he has checked are real money
                                     of their own, never the same money as a same-size payment beside them: counted, no doubt shown */
const CM_SYS = 2; const CM_FIRST = 10; const CM_LATER = 5;
/* 31 Dec 2026 (Matthew: "My commissions going forward is 5% month to month on all sponsors that weve obtain since I started"; "Start the 5% in
   January"): the sponsor rate is CM_SYS_NEW for every payment whose commission month is CM_SYS_FROM or later (the month it came in, or its
   CM_MOVE month: Lux & Lav's 30 Dec $1,000 moved to January is 5%, Matthew 31 Dec). Earlier months stay at CM_SYS. Leads of his or Claire's keep
   10% first, then 5%. */
const CM_SYS_NEW = 5; const CM_SYS_FROM = '2027-01';
const CM_TTL = 600;                      /* QuickBooks read again on page open after 10 minutes */
const CM_TEST = ['matt house', 'brandon test', 'matt test', 'brqnd 2wr'];
/* 17 Dec 2026 (Matthew): the five deals landed so far were nobody's lead of his or Claire's: Zenith and Sky Vending, Active Nutrition, Castle Rock
   Hormone Health, Traveling Tom's, Lux & Lav (sponsor card ids) */
const CM_SEED_OTHER = ['9b7e349a2f', 'c92f13dc45', 'a2a8433c9e', 'ba21298061', '4b01ccf9c0'];
/* 28 Dec 2026 (Matthew: "add suri and muthu to my landed commissions at 10% I will see what price point and what dates they are but add it so I do not
   forget"): deals that came from his outreach but were closed off the desk, by someone else, so the desk has no sponsor card for them. Each counts at
   'rate'% of every payment QuickBooks shows from a customer whose name matches 'match' or whose id is in 'cust' (read only), paid on the paycheck after it comes in. Wildcraft
   replied to his venue email 8 Dec and he set up their tour for 12 Dec; Nneka signed the agreement and took the deposit without telling him. */
const CM_LANDED = [
    ['key' => 'wildcraft', 'company' => 'Wildcraft Farmers Market', 'who' => 'Sari Kimbell (owner) and Muthu', 'what' => 'Event rental', 'closedBy' => 'Nneka',
     'rate' => 10, 'match' => 'wildcraft', 'cust' => ['100000301'], 'since' => '2026-12-08',
     'note' => 'Your lead: they replied to your venue email on 8 Dec and you set up their tour for 12 Dec. Nneka signed the agreement and took the deposit (QuickBooks invoice 1237, 21 Dec: Multicourt Rental, January deposit, under Sari Kimbell). Matthew (28 Dec, confirmed 30 Dec): 10% of the whole rental, taken as the money comes in. The rental (Tyler, 29 Dec): every Saturday 9 Jan to 24 Apr 2027, 5 courts; January $3,000, February $3,200, March $3,600, April $4,000; $13,800 in all, so 10% is $1,380. The $1,875 deposit counts toward April (April balance $2,125), and its $187.50 was paid in December, so nothing more is claimed on it.'],
];
/* 30 Dec 2026 (Matthew: "add it to my commissions for next month. I already sent lance out the email for this months comissions"): a payment whose
   commission goes on a later month than the rule gives: [company match (lower case, part of the name), the day it came in (or a month, Y-m: any
   day in it), the month it is paid in, why] */
const CM_MOVE = [
    ['lux', '2026-12-30', '2027-01', 'Moved to January: December’s commissions were already sent to Lance (Matthew, 30 Dec)'],
    /* 1 Jan 2027: Oak & Loom's $2,500 deposit, taken by Scott in December, is the January 2027 payment under the signed agreement (section 2) */
    ['oakandloom', '2026-12', '2027-01', 'Counted in January: the deposit is the January 2027 payment under the agreement (section 2), and December’s commissions were already sent to Lance'],
];
const CM_STATEMENT = 'https://claude.ai/artifact/EkkBAo1b6b1DjRdDAhZPi9';
const CM_LEADS = ['matthew' => 'Matthew’s lead', 'claire' => 'Claire’s lead', 'other' => 'Not our lead (2%, 5% from Jan 2027)'];

/** Matthew's own sign-in, not looking through someone's eyes, not J.A.R.V.I.S. */
function cmMay(string $me): bool { return strcasecmp(trim($me), CM_OWNER) === 0 && !defined('DESK_VIEWER') && !defined('DESK_VIA'); }
function cmState(): array { $s = dlJ('commissions.json', []); return ['lead' => (array) ($s['lead'] ?? []), 'received' => (array) ($s['received'] ?? []), 'cust' => (array) ($s['cust'] ?? [])]; }
function cmIsTest(string $company): bool { return in_array(strtolower(trim((string) preg_replace('/\s+/', ' ', $company))), CM_TEST, true); }
function cmNorm(string $s): string { return (string) preg_replace('/[^a-z0-9]/', '', strtolower(str_replace(['&', '’', "'"], ['and', '', ''], $s))); }
function cmMonthName(string $ym): string { return date('F Y', (int) strtotime($ym . '-01')); }
/** the Friday after a day ('Y-m-d'): the paycheck after a payment comes in */
function cmNextPayday(string $day): string { $t = (int) strtotime($day . ' 12:00'); return date('Y-m-d', (int) strtotime('next friday', $t)); }

/** the sponsors on the desk with a deal that counts: signed, or money in; test deals and removed ones left out. One per sponsor card. */
function cmSponsors(): array {
    $S = [];
    foreach (dlAll() as $D) {
        /* 29 Dec 2026 (Matthew closed Traveling Tom's deal, "yes do both"): a closed deal that took money still counts for what it paid */
        if ((!empty($D['off']) && empty($D['pays'])) || cmIsTest((string) ($D['company'] ?? ''))) continue;
        $pays = (array) ($D['pays'] ?? []);
        if (empty($D['signed']) && !$pays) continue;
        $id = (string) ($D['id'] ?? ''); if ($id === '') continue;
        $made = PHP_INT_MAX; foreach ((array) ($D['versions'] ?? []) as $v) $made = min($made, (int) ($v['at'] ?? PHP_INT_MAX));
        if ($made === PHP_INT_MAX) $made = (int) ($D['at'] ?? time());
        $x = $S[$id] ?? ['id' => $id, 'company' => (string) $D['company'], 'deals' => [], 'signed' => 0, 'made' => PHP_INT_MAX, 'cust' => [], 'desk' => []];
        $x['company'] = (string) $D['company']; $x['deals'][] = (string) $D['did']; $x['made'] = min($x['made'], $made);
        if (!empty($D['signed'])) $x['signed'] = max($x['signed'], (int) ($D['signed']['at'] ?? 0));
        foreach ([$D['pay']['cust'] ?? '', $D['dpay']['cust'] ?? '', $D['ach']['cust'] ?? ''] as $c) if (preg_match('/^\d{1,20}$/', (string) $c)) $x['cust'][(string) $c] = 1;
        foreach ($pays as $p) { $a = (int) ($p['amount'] ?? 0); if ($a === 0) continue;
            $x['desk'][] = ['day' => function_exists('dlPayDay') ? dlPayDay($p) : date('Y-m-d', (int) ($p['at'] ?? time())), 'amount' => $a, 'how' => (string) ($p['how'] ?? ''), 'note' => mb_substr((string) ($p['note'] ?? ''), 0, 160)]; }
        $S[$id] = $x;
    }
    return $S;
}

/** whose lead the desk's history says: ['matthew'|'claire'|'other', why] */
function cmLeadAuto(?array $R): array {
    if (!$R) return ['other', 'No desk card found'];
    $reached = false; $rule = '';
    foreach ((array) ($R['touches'] ?? []) as $t) {
        $by = (string) ($t['by'] ?? ''); $out = (string) ($t['out'] ?? '');
        if ($by === 'Emailed by Matthew') $reached = true;
        if ($by === PE_BY && $out === 'booked') { $reached = true; $rule = 'they booked a tour from your email'; }
        if ($by === PE_BY && !empty($t['mail']['his']) && in_array($out, ['replied', 'auto'], true)) { $reached = true; if ($rule === '') $rule = 'they replied to your email'; }
    }
    $claire = false; foreach ((array) ($R['added'] ?? []) as $c) if (strcasecmp(trim((string) ($c['by'] ?? '')), 'Claire') === 0) $claire = true;
    if ($claire && $reached) return ['claire', 'Claire added the contact your email reached'];
    if ($rule !== '' && strcasecmp((string) ($R['owner'] ?? ''), CM_OWNER) === 0) return ['matthew', 'Yours by the reply rule: ' . $rule];
    return ['other', 'Not yours or Claire’s by the desk’s history'];
}

/** Peak's QuickBooks money since CM_FROM, read only, kept in deals/commissions-cache.json: ['at', 'tx' => [...], 'err'] */
function cmFetch(bool $force = false): array {
    $c = dlJ('commissions-cache.json', []);
    if (!$force && !empty($c['at']) && (int) $c['at'] > time() - CM_TTL && empty($c['err'])) return $c;
    if (empty(qbOut(false)['on'])) return ['at' => (int) ($c['at'] ?? 0), 'tx' => (array) ($c['tx'] ?? []), 'old' => (array) ($c['old'] ?? []), 'err' => 'QuickBooks isn’t connected to the desk.'];
    $tx = [];
    foreach (['Payment', 'SalesReceipt', 'RefundReceipt'] as $T) {
        for ($at = 1, $page = 0; $page < 20; $at += 1000, $page++) {
            $x = qbQuery("select * from $T where TxnDate >= '" . CM_FROM . "' STARTPOSITION $at MAXRESULTS 1000");
            if (isset($x['error'])) { $c['err'] = 'QuickBooks didn’t answer just now (' . mb_substr((string) $x['error'], 0, 140) . ').'; $c['tried'] = time(); dlW('commissions-cache.json', $c); return ['at' => (int) ($c['at'] ?? 0), 'tx' => (array) ($c['tx'] ?? []), 'old' => (array) ($c['old'] ?? []), 'err' => $c['err']]; }
            $rows = (array) ($x['rows'][$T] ?? []);
            foreach ($rows as $r) {
                $linked = false; foreach ((array) ($r['Line'] ?? []) as $L) if (!empty($L['LinkedTxn'])) $linked = true;
                $tx[] = ['type' => $T, 'id' => (string) ($r['Id'] ?? ''), 'doc' => (string) ($r['DocNumber'] ?? ''), 'day' => (string) ($r['TxnDate'] ?? ''), 'cust' => (string) ($r['CustomerRef']['value'] ?? ''),
                    'name' => (string) ($r['CustomerRef']['name'] ?? ''), 'amount' => (int) round((float) ($r['TotalAmt'] ?? 0) * 100), 'unapplied' => (int) round((float) ($r['UnappliedAmt'] ?? 0) * 100), 'linked' => $linked];
            }
            if (count($rows) < 1000) break;
        }
    }
    /* 17 Dec: did each desk sponsor's customer pay Peak before his start date? (one look per customer and type, read only) */
    $old = [];
    foreach (cmCustMap($tx, cmState(), cmSponsors()) as $m) foreach (array_keys($m['cust']) as $cid) {
        if (!preg_match('/^\d{1,20}$/', (string) $cid) || isset($old[$cid])) continue; $old[$cid] = '';
        foreach (['Payment', 'SalesReceipt'] as $T) {
            $x = qbQuery("select Id, TxnDate from $T where CustomerRef = '$cid' and TxnDate < '" . CM_START . "' ORDERBY TxnDate MAXRESULTS 1");
            if (isset($x['error'])) { $c['err'] = 'QuickBooks didn’t answer just now (' . mb_substr((string) $x['error'], 0, 140) . ').'; $c['tried'] = time(); dlW('commissions-cache.json', $c); return ['at' => (int) ($c['at'] ?? 0), 'tx' => (array) ($c['tx'] ?? []), 'old' => (array) ($c['old'] ?? []), 'err' => $c['err']]; }
            $d = (string) ($x['rows'][$T][0]['TxnDate'] ?? ''); if ($d !== '' && ($old[$cid] === '' || $d < $old[$cid])) $old[$cid] = $d;
        }
    }
    $c = ['at' => time(), 'tx' => $tx, 'old' => $old, 'err' => '']; dlW('commissions-cache.json', $c);
    return $c;
}
/** the hourly run (php desk.php rescan): read QuickBooks again when it is connected; quiet */
function cmRefresh(): void { if (!empty(qbOut(false)['on'])) cmFetch(true); }

/** each desk sponsor's QuickBooks customers: the ones the desk used, his override, else one unique name match in the money: [id => [cust => 1, ...]] (+ '_why' notes) */
function cmCustMap(array $tx, array $st, array $SP): array {
    $byName = []; foreach ($tx as $t) if ($t['cust'] !== '') $byName[$t['cust']] = cmNorm($t['name']);
    $out = [];
    foreach ($SP as $id => $S) {
        $cust = $S['cust']; $why = ''; if (!empty($st['cust'][$id])) $cust[(string) $st['cust'][$id]] = 1;
        if (!$cust) {
            $n = cmNorm($S['company']); $hit = [];
            if (strlen($n) >= 6) foreach ($byName as $cid => $cn) if ($cn !== '' && strlen($cn) >= 6 && (str_starts_with($cn, $n) || str_starts_with($n, $cn))) $hit[$cid] = $cn;
            if (count($hit) === 1) $cust[(string) array_key_first($hit)] = 1;
            elseif (count($hit) > 1) $why = 'More than one QuickBooks customer has a name like this one, so none was picked: the desk’s own records are used.';
        }
        $out[$id] = ['cust' => $cust, 'why' => $why];
    }
    return $out;
}
/** everything the page shows, from QuickBooks' copy ($raw) and Matthew's choices */
function cmBuild(array $raw): array {
    $st = cmState(); $R = recs('sponsor'); $tx = (array) ($raw['tx'] ?? []); $out = []; $now = time(); $ym = date('Y-m');
    $M = []; $SP = cmSponsors(); $CM = cmCustMap($tx, $st, $SP); $old = (array) ($raw['old'] ?? []); $before = [];
    foreach ($SP as $id => $S) {
        $cust = $CM[$id]['cust']; $why = $CM[$id]['why'] !== '' ? [$CM[$id]['why']] : [];
        /* only NEW sponsors (17 Dec): one that paid Peak before his start date is left out, every payment */
        $first = ''; foreach (array_keys($cust) as $c) if (!empty($old[$c]) && ($first === '' || $old[$c] < $first)) $first = (string) $old[$c];
        if ($first !== '') { $before[] = ['id' => $id, 'company' => $S['company'], 'first' => $first]; continue; }
        $from = max(CM_FROM, date('Y-m-d', $S['made'] - 30 * 86400));
        $mine = array_values(array_filter($tx, fn($t) => isset($cust[$t['cust']]) && $t['day'] >= $from && $t['amount'] !== 0 && !($t['type'] === 'Payment' && in_array((string) $t['id'], CM_NOT_MONEY, true))));
        usort($mine, fn($a, $b) => [$a['day'], $a['type'], $a['id']] <=> [$b['day'], $b['type'], $b['id']]);
        $pays = []; $doubt = [];
        if ($mine) {
            foreach ($mine as $t) {
                if ($t['type'] === 'Payment' && !$t['linked'] && $t['unapplied'] >= $t['amount'] && !in_array((string) $t['id'], CM_REAL_PAY, true)) {
                    $twin = null; foreach ($mine as $u) if ($u !== $t && $u['type'] !== 'RefundReceipt' && $u['amount'] === $t['amount'] && abs((int) strtotime($u['day']) - (int) strtotime($t['day'])) <= 14 * 86400 && !($u['type'] === 'Payment' && !$u['linked'] && $u['unapplied'] >= $u['amount'] && (int) $u['id'] > (int) $t['id'])) { $twin = $u; break; }
                    if ($twin) { $doubt[] = 'QuickBooks also has a payment of ' . dlUsd($t['amount']) . ' on ' . date('j M', (int) strtotime($t['day'])) . ' (Payment ' . $t['id'] . ', not applied to any invoice). It looks like the same money as the ' . ($twin['type'] === 'SalesReceipt' ? 'sales receipt' : 'payment') . ' of ' . date('j M', (int) strtotime($twin['day'])) . ', so it is counted once. Check with Nathan.'; continue; }
                }
                $src = $t['type'] === 'SalesReceipt' ? 'Sales receipt' . ($t['doc'] !== '' ? ' ' . $t['doc'] : '') : ($t['type'] === 'RefundReceipt' ? 'Refund' . ($t['doc'] !== '' ? ' ' . $t['doc'] : '') : 'Payment' . ($t['linked'] ? '' : ' (not applied to an invoice)'));
                $pays[] = ['day' => $t['day'], 'amount' => $t['type'] === 'RefundReceipt' ? -abs($t['amount']) : $t['amount'], 'src' => $src, 'qb' => true];
            }
        } else {
            foreach ($S['desk'] as $p) $pays[] = ['day' => $p['day'], 'amount' => $p['amount'], 'src' => 'The desk’s record (' . (DL_HOW[$p['how']] ?? $p['how']) . ')' . ($p['note'] !== '' ? ': ' . $p['note'] : ''), 'qb' => false];
            usort($pays, fn($a, $b) => strcmp($a['day'], $b['day']));
            if ($pays) $why[] = 'QuickBooks shows nothing for this sponsor yet, so these are the desk’s own payment records.';
        }
        [$auto, $autoWhy] = cmLeadAuto($R[$id] ?? null);
        $set = $st['lead'][$id] ?? null; $seed = in_array($id, CM_SEED_OTHER, true);
        $lead = is_array($set) && isset(CM_LEADS[$set['v'] ?? '']) ? (string) $set['v'] : ($seed ? 'other' : $auto);
        $leadWhy = is_array($set) && isset(CM_LEADS[$set['v'] ?? '']) ? 'You set this' : ($seed ? 'You decided 17 Dec: not your or Claire’s lead' : $autoWhy);
        $lines = []; $firstDone = false; $lastRate = $lead === 'other' ? CM_SYS : CM_FIRST;
        foreach ($pays as $p) {
            $mv = null; foreach (CM_MOVE as $x) if (($p['day'] === $x[1] || (strlen($x[1]) === 7 && str_starts_with((string) $p['day'], $x[1] . '-'))) && str_contains(cmNorm((string) $S['company']), $x[0])) $mv = $x;
            $sys = ($mv ? $mv[2] : substr($p['day'], 0, 7)) >= CM_SYS_FROM ? CM_SYS_NEW : CM_SYS;
            if ($lead === 'other') $rate = $sys;
            elseif ($p['amount'] < 0) $rate = $lastRate;
            else { $rate = $firstDone ? CM_LATER : CM_FIRST; $firstDone = true; $lastRate = $rate; }
            $com = (int) round($p['amount'] * $rate / 100);
            $payday = $rate === CM_FIRST ? cmNextPayday($p['day']) : '';
            $pm = $rate === CM_FIRST ? substr($payday, 0, 7) : substr($p['day'], 0, 7);
            if ($mv) { $pm = $mv[2]; }
            $lines[] = $p + ['rate' => $rate, 'commission' => $com, 'payMonth' => $pm, 'payWhen' => $mv ? 'the last paycheck of ' . cmMonthName($pm) . ' (' . $mv[3] . ')' : ($rate === CM_FIRST ? 'the paycheck after it came in (Fri ' . date('j M', (int) strtotime($payday)) . ')' : 'the last paycheck of ' . cmMonthName($pm))];
            $dm = substr($p['day'], 0, 7);
            $M[$dm] = $M[$dm] ?? ['collected' => 0, 'owed' => 0]; $M[$dm]['collected'] += $p['amount'];
            $M[$pm] = $M[$pm] ?? ['collected' => 0, 'owed' => 0]; $M[$pm]['owed'] += $com;
        }
        $card = $R[$id] ?? [];
        if (in_array((string) ($card['stage'] ?? ''), ['notnow', 'lost'], true)) $why[] = 'On hold on the desk (' . (($card['stage'] ?? '') === 'lost' ? 'Lost' : 'Not now') . ').';
        $out[] = ['id' => $id, 'company' => $S['company'], 'signed' => $S['signed'] ? date('Y-m-d', $S['signed']) : '', 'lead' => $lead, 'leadWhy' => $leadWhy, 'auto' => $auto, 'set' => is_array($set) || $seed,
            'from' => $mine ? 'quickbooks' : 'desk', 'lines' => $lines, 'collected' => array_sum(array_column($lines, 'amount')), 'commission' => array_sum(array_column($lines, 'commission')), 'notes' => array_merge($why, $doubt), 'doubts' => count($doubt)];
    }
    /* 28 Dec: deals of his closed off the desk (CM_LANDED): rate% of every payment from a matching QuickBooks customer */
    $landed = [];
    foreach (CM_LANDED as $L) {
        $lines = [];
        foreach ($tx as $t) {
            if ($t['amount'] === 0 || $t['day'] < $L['since'] || !(str_contains(cmNorm($t['name']), $L['match']) || in_array((string) $t['cust'], (array) ($L['cust'] ?? []), true))) continue;
            $amt = $t['type'] === 'RefundReceipt' ? -abs($t['amount']) : $t['amount']; $com = (int) round($amt * $L['rate'] / 100);
            $payday = cmNextPayday($t['day']); $pm = substr($payday, 0, 7);
            $lines[] = ['day' => $t['day'], 'amount' => $amt, 'src' => ($t['type'] === 'SalesReceipt' ? 'Sales receipt' : ($t['type'] === 'RefundReceipt' ? 'Refund' : 'Payment')) . ' from ' . $t['name'],
                'rate' => $L['rate'], 'commission' => $com, 'payMonth' => $pm, 'payWhen' => 'the paycheck after it came in (Fri ' . date('j M', (int) strtotime($payday)) . ')'];
            $dm = substr($t['day'], 0, 7);
            $M[$dm] = $M[$dm] ?? ['collected' => 0, 'owed' => 0]; $M[$dm]['collected'] += $amt;
            $M[$pm] = $M[$pm] ?? ['collected' => 0, 'owed' => 0]; $M[$pm]['owed'] += $com;
        }
        usort($lines, fn($a, $b) => strcmp($a['day'], $b['day']));
        $landed[] = ['key' => $L['key'], 'company' => $L['company'], 'who' => $L['who'], 'what' => $L['what'], 'closedBy' => $L['closedBy'], 'rate' => $L['rate'], 'note' => $L['note'],
            'lines' => $lines, 'collected' => array_sum(array_column($lines, 'amount')), 'commission' => array_sum(array_column($lines, 'commission'))];
    }
    $last = fn($x) => $x['lines'] ? (string) $x['lines'][count($x['lines']) - 1]['day'] : '';
    usort($out, fn($a, $b) => strcmp($last($b), $last($a)) ?: strcasecmp($a['company'], $b['company']));   /* the newest money first */
    krsort($M); $months = [];
    foreach ($M as $k => $m) { $rc = $st['received'][$k] ?? null; $months[] = ['month' => $k, 'name' => cmMonthName($k), 'collected' => $m['collected'], 'owed' => $m['owed'], 'received' => is_array($rc), 'receivedAt' => is_array($rc) ? (int) ($rc['at'] ?? 0) : 0, 'now' => $k === $ym, 'past' => $k < $ym]; }
    $T = ['collected' => array_sum(array_column($out, 'collected')) + array_sum(array_column($landed, 'collected')), 'commission' => array_sum(array_column($out, 'commission')) + array_sum(array_column($landed, 'commission'))];
    $T['received'] = array_sum(array_map(fn($m) => $m['received'] ? $m['owed'] : 0, $months)); $T['outstanding'] = $T['commission'] - $T['received'];
    $cur = null; foreach ($months as $m) if ($m['now']) $cur = $m;
    return ['ok' => true, 'sponsors' => $out, 'months' => $months, 'totals' => $T, 'month' => ['month' => $ym, 'name' => cmMonthName($ym), 'owed' => $cur ? $cur['owed'] : 0, 'received' => $cur ? $cur['received'] : false],
        'qb' => ['at' => (int) ($raw['at'] ?? 0), 'err' => (string) ($raw['err'] ?? '')], 'rates' => ['sys' => CM_SYS, 'sysNew' => CM_SYS_NEW, 'sysFrom' => CM_SYS_FROM, 'first' => CM_FIRST, 'later' => CM_LATER], 'leads' => CM_LEADS, 'statement' => CM_STATEMENT, 'start' => CM_START, 'before' => $before, 'landed' => $landed, 'today' => date('Y-m-d', $now)];
}

/** the home tile's line: this month's owed total, from the copy only (never QuickBooks); null when it can't be had */
function cmTile(): ?array {
    try { $b = cmBuild(dlJ('commissions-cache.json', [])); return ['owed' => $b['month']['owed'], 'name' => date('F'), 'received' => $b['month']['received'], 'doubts' => array_sum(array_column($b['sponsors'], 'doubts'))]; }
    catch (Throwable $e) { error_log('peak commissions tile: ' . $e->getMessage()); return null; }
}

/** the page's two calls; desk.php handle() sends them here with the real sign-in ($real) and the person answered as ($me) */
function cmAction(string $action, bool $isPost, array $body, string $real, string $me): array {
    if (!inIsOwner($real) || !cmMay($me) || strcasecmp($real, $me) !== 0) fail('This page is Matthew’s own.', 403);
    if ($action === 'comm') {
        if ($isPost) fail('GET only.', 405);
        $fresh = (string) ($_GET['fresh'] ?? '') === '1'; $c = dlJ('commissions-cache.json', []);
        if ($fresh && !empty($c['tried']) && (int) $c['tried'] > time() - 30) $fresh = false;   /* Refresh at most every 30 seconds */
        if ($fresh) { $c['tried'] = time(); dlW('commissions-cache.json', $c); }
        return cmBuild(cmFetch($fresh));
    }
    if (!$isPost) fail('POST required', 405);
    $id = (string) ($body['id'] ?? ''); $mo = (string) ($body['month'] ?? '');
    dlLock(function () use ($body, $id, $mo, $me) {
        $s = dlJ('commissions.json', []); $s['lead'] = (array) ($s['lead'] ?? []); $s['received'] = (array) ($s['received'] ?? []);
        if ($id !== '') {
            if (!preg_match('/^[0-9a-f]{6,20}$/', $id) || !isset(cmSponsors()[$id])) fail('No such sponsor.', 404);
            $v = $body['lead'] ?? null;
            if ($v === null || $v === '') unset($s['lead'][$id]);
            elseif (isset(CM_LEADS[(string) $v])) $s['lead'][$id] = ['v' => (string) $v, 'by' => $me, 'at' => time()];
            else fail('Matthew’s, Claire’s or not our lead.');
        } elseif ($mo !== '') {
            if (!preg_match('/^20\d\d-(0[1-9]|1[0-2])$/', $mo)) fail('Which month?');
            if (!empty($body['received'])) $s['received'][$mo] = ['at' => time(), 'by' => $me]; else unset($s['received'][$mo]);
        } else fail('Nothing to change.');
        if (!dlW('commissions.json', $s)) fail('Not saved. Try again.', 500);
    });
    return cmBuild(cmFetch(false));   /* outside the lock: it may read QuickBooks */
}
