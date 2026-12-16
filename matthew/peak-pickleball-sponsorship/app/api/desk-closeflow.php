<?php
/* The new close (13 Dec 2026, Matthew: "give tour - make proposal - Brandon goes over the final version of the contract with them in person,
   after each agreement there needs to be a checkbox that they click to signify they went over the contract. Afterwards brandon takes
   deposit. They sign a simplified version of the contract. ... this part needs to include 3 bubbles that says, take deposit, go over full
   contract, sign simplified version. and each button also needs a skip option. - Welcome email goes out - Shortly after full agreement to
   sign goes out - they sign - tyler signs - Then ACH payment goes out. This needs to replace our currently infrastructe but because i know
   they are inconsistent about how they do things I need to have the old infrasture just stored somewhere and not deleted.")
   His answers: a tick after Section 1, 2 and 3 of the full agreement; the full agreement goes 30 minutes after the welcome; the welcome goes
   when Brandon finishes the three bubbles (each done or skipped), never on the deposit alone. desk-contracts.php item 9 has the whole picture.

   The full agreement is Scott's (contracts/scott-standard-sponsorship-agreement-2026-12-11.txt, word for word; the desk's copy with the
   merge fields is contracts/sponsorship-agreement-FULL-TEMPLATE-scott-2026-12-11.txt; since 15 Dec -2026-12-15.txt, 2.1 bank-only QuickBooks autopay), a template version with kind "full" in contracts.json
   (php desk.php cfload full <file> --go "<Matthew's words>"). The simplified version (the short form) is contracts.json "sf" (php desk.php
   cfload sf <file> --go ...); while its first line is a [DRAFT ...] bracket the desk refuses "Sign simplified version" (Skip still works).
   Matthew approved the short form wording on 13 Dec 2026 ("the short form wording is approved"): the approved copy, word for word with
   the DRAFT line removed, is contracts/sponsorship-short-form-2026-12-13.txt; the draft stays beside it.
   Classic (today's close up to 13 Dec: the deposit sends the welcome and the one-page agreement with the Sponsorship Terms tick) is kept
   whole and one switch away: the admin setting "Close flow" (contracts.json set.flow: new | classic; unset = classic), a proposal's own
   "Use the classic close" (D['flow']), and every proposal that had a payment, a contract or a welcome before this build (CF_SINCE).
   The simplified proposal form (Matthew, 13 Dec: "type of sponsor, how much, for how long, and then also lets display the tiers of the
   sponsor perks for them to choose from then a note for adding any additional perks, and a note for adding any additional notes"): the
   tiers are CF_TIERS (Peak's "New Sponsorship Package - Monthly Sponsorship Options" flyer); the 16 packages and the add-on catalog stay
   stored and come back with Classic. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const CF_SINCE = 1797189905;   /* 13 Dec 2026, 12:25 pm Colorado time (this build): a proposal with a payment, a contract or a welcome before it stays Classic */
const CF_GAP = 1800;           /* the full agreement 30 minutes after the welcome (Matthew 13 Dec) */
const CF_VIA = 'automatic after the in-person step';
const CF_RULE = 'Matthew 13 Dec 2026: "Welcome email goes out - Shortly after full agreement to sign goes out" (30 minutes after the welcome, once the three bubbles are done or skipped)';
const CF_SECTIONS = [1 => 'Sponsorship Summary', 2 => 'Standard Sponsorship Terms', 3 => 'General Legal Provisions'];
/* 13 Dec (Matthew: "remove the word simplified and just say I have been explained the terms and agreement and I consent"): the tick's words, kept with the signature */
const CF_SF_CONSENT = 'The terms and agreement have been explained to me, and I consent.';
const CF_SF_WAIT = 'The short form is still a draft: Matthew and Scott approve its wording before anyone signs it. Skip it for now.';
const CF_FULL_WAIT = 'Scott’s full agreement is not in the desk yet.';
const CF_STEPS = ['dep' => 'Take deposit', 'over' => 'Go over full contract', 'sf' => 'Sign the short form'];
/* Peak's "New Sponsorship Package - Monthly Sponsorship Options" flyer (Matthew 13 Dec: list prices per month, every tier a 2-year term; its
   wording). One place: the proposal form, the card, the agreement's 1.1 and the short form all read it. */
const CF_TIERS = [
    1 => ['price' => 650, 'excl' => false, 'perks' => ['1 of 6 logos on a court', '1 Unlimited Membership', 'Digital signage', 'Logo in Peak newsletters', 'Lobby tabling once per quarter', 'No tournament access']],
    2 => ['price' => 850, 'excl' => false, 'perks' => ['2 Unlimited Memberships', 'Digital signage', '1 of 4 logos on a court', 'Logo in Peak newsletters', 'Tournament access', 'Lobby tabling once per month']],
    3 => ['price' => 1650, 'excl' => true, 'perks' => ['1 of 2 logos on a court', 'Category exclusivity', '3 Unlimited Memberships (2 for owners + 1 for management personnel)', 'Digital signage', 'Logo in Peak newsletters', 'Tournament access', 'Lobby tabling once per week', '1 pass to an expo each year']],
    4 => ['price' => 2000, 'excl' => true, 'perks' => ['1 of 2 logos on a court', 'Category exclusivity', '4 Unlimited Memberships (2 for owners + 2 for management personnel)', 'Digital signage', 'Logo in Peak newsletters', 'Tournament access', 'Lobby tabling up to 8 times per month', 'Free entry into all Peak-hosted expos each year', 'Up to 10 additional monthly memberships for employees']],
];
const CF_TIER_MONTHS = 24;
const CF_TIER_FOOT = ['Recommended values are per month. Type the price you agree with the sponsor below.', 'Sponsor is responsible for signage costs on all packages.'];
/* 13 Dec 2026 (Matthew: "That prices isnt being used, its a recommeded value but no the price we will be offering the contract at. So lets remove the prices to the perks. But you can leave it on as recommended value. And then allow the people closing the deal to add in their own price"):
   a tier is named Tier 1-4 everywhere (form, agreement, short form); its flyer price is only a recommended value, never typed in for them */
function cfTierName(int $n): string { return isset(CF_TIERS[$n]) ? 'Tier ' . $n : ''; }
function cfTierRec(int $n): string { return isset(CF_TIERS[$n]) ? 'Recommended value: $' . number_format(CF_TIERS[$n]['price']) . ' / month' : ''; }
function cfTiersOut(): array { $o = []; foreach (CF_TIERS as $n => $t) $o[] = ['n' => $n, 'name' => cfTierName($n), 'label' => 'Tier ' . $n, 'rec' => cfTierRec($n)] + $t; return ['tiers' => $o, 'months' => CF_TIER_MONTHS, 'foot' => CF_TIER_FOOT]; }

/* ---- the simplified proposal (dlCalc's input and the version's own fields) ---- */
/** the simple form's fields, cleaned: type, amount (dollars a month), tier (0-4), perks, notes; null when the input is not the simple form */
function cfSimpleIn($in): ?array {
    if (!is_array($in)) return null;
    $tier = (int) ($in['tier'] ?? 0); if (!isset(CF_TIERS[$tier])) $tier = 0;
    return ['type' => clean($in['type'] ?? '', 80), 'amount' => dlMoney($in['amount'] ?? null), 'tier' => $tier, 'perks' => dlSpecialIn($in['perks'] ?? ''), 'notes' => dlSpecialIn($in['notes'] ?? '')];
}
/** Category exclusivity on a proposal (13 Dec): on (Yes/No, default No) and the category */
function cfExclIn($in): array { $in = is_array($in) ? $in : []; $on = !empty($in['on']); return ['on' => $on, 'cat' => $on ? clean($in['cat'] ?? '', 80) : '']; }
function cfExclOf(array $ver): array { $e = is_array($ver['excl'] ?? null) ? $ver['excl'] : []; return ['on' => !empty($e['on']), 'cat' => (string) ($e['cat'] ?? '')]; }
/** a tier's perks as the agreement lists them */
function cfTierPerks(int $n): array { return CF_TIERS[$n]['perks'] ?? []; }

/* ---- the close flow ---- */
function cfConfFlow(?array $A = null): string { $s = ($A ?? ctAll())['set']; return ($s['flow'] ?? '') === 'new' ? 'new' : 'classic'; }
/** money, a contract or a welcome on this proposal while the close was Classic (before this build, or before the switch to New): it stays
    Classic; and any one-page (Classic) agreement ever sent for it */
function cfOld(array $D, array $A): bool {
    $s = $A['set']; $since = max(CF_SINCE, ($s['flow'] ?? '') === 'new' ? (int) ($s['flowAt'] ?? 0) : 0);
    foreach ((array) ($D['pays'] ?? []) as $p) if ((int) ($p['at'] ?? 0) < $since) return true;
    foreach ((array) ($D['post'] ?? []) as $p) if (is_array($p) && (int) ($p['at'] ?? 0) > 0 && (int) $p['at'] < $since) return true;
    if (!empty($D['auto']['sent'])) foreach ((array) $D['auto']['sent'] as $p) if ((int) ($p['at'] ?? 0) < $since) return true;
    if (!empty($D['signed']) && (int) ($D['signed']['at'] ?? 0) < $since) return true;
    foreach (['dpay', 'pay'] as $k) if (!empty($D[$k]['inv']) && (int) ($D[$k]['at'] ?? 0) < $since) return true;
    foreach ($A['c'] as $c) if (($c['did'] ?? '') === ($D['did'] ?? '') && ((int) ($c['at'] ?? 0) < $since || ($c['kind'] ?? '') !== 'full')) return true;
    return false;
}
/** [flow, why]: flow new | classic | custom; why: custom | proposal (its own Use the classic close) | old (before this build) | setting | done (the in-person step finished) */
function cfFlowWhy(array $D, ?array $A = null): array {
    if (dlCustom($D)) return ['custom', 'custom'];
    if ((string) ($D['flow']['k'] ?? '') === 'classic') return ['classic', 'proposal'];
    if (!empty($D['ip']['done'])) return ['new', 'done'];
    $A ??= ctAll();
    if (cfOld($D, $A)) return ['classic', 'old'];
    return [cfConfFlow($A), 'setting'];
}
function cfFlow(array $D, ?array $A = null): string { return cfFlowWhy($D, $A)[0]; }
/** the template kind a proposal's agreement is sent with: Scott's full agreement in the new close, the one-page agreement in Classic */
function cfKind(array $D, ?array $A = null): string { return cfFlow($D, $A) === 'new' ? 'full' : 'classic'; }
function cfTplKindOf(array $A, int $v): string { foreach ($A['tpl'] as $t) if ((int) $t['v'] === $v) return (string) ($t['kind'] ?? '') === 'full' ? 'full' : 'classic'; return 'classic'; }

/* ---- the simplified version (the short form) ---- */
function cfSfDraft(string $t): bool { return trim($t) === '' || stripos($t, '[DRAFT') !== false || stripos($t, '[PLACEHOLDER') !== false; }
/** the newest short form: v, text (as saved), draft */
function cfSf(?array $A = null): array {
    $L = ($A ?? ctAll())['sf']; if (!$L) return ['v' => 0, 'text' => '', 'draft' => true];
    $t = $L[count($L) - 1]; return $t + ['draft' => cfSfDraft((string) $t['text'])];
}
/** its text without the [DRAFT ...] line (shown with a note while it is a draft) */
function cfSfBody(string $t): string { $L = explode("\n", str_replace(["\r\n", "\r"], "\n", $t)); if ($L && preg_match('/^\s*\[(DRAFT|PLACEHOLDER)[^\]]*\]\s*$/i', $L[0])) array_shift($L); return trim(implode("\n", $L)); }
/** what was paid on the proposal, for {deposit_today} (13 Dec: the amount and how, else "No deposit was taken today.") */
function cfDepToday(array $D): string {
    $P = array_values(array_filter((array) ($D['pays'] ?? []), fn($p) => (int) ($p['amount'] ?? 0) > 0));
    if (!$P && !empty($D['dpay']['inv']) && empty($D['dpay']['paid'])) return 'Sponsor is paying a deposit of ' . ctMoney((int) $D['dpay']['amount']) . ' by QuickBooks invoice ' . qbDocOf((string) ($D['dpay']['doc'] ?? '')) . ', sent ' . ctDay(date('Y-m-d', (int) ($D['dpay']['at'] ?? time()))) . '.';   /* 13 Dec: the bubble's invoice, not paid yet */
    if (!$P) return 'No deposit was taken today.';
    return implode("\n", array_map(fn($p) => 'Sponsor paid a deposit of ' . ctMoney((int) $p['amount']) . ' by ' . (DL_HOW[(string) ($p['how'] ?? '')] ?? 'other') . ' on ' . ctDay(dlPayDay($p)) . '.', $P));
}
/* 13 Dec 2026, later (Matthew: "shouldnt the deposit part be in the section that has the skip? doesnt make since to have a toggle to turn of
   deposit while having the option to skip deposit later on"): on the new close the proposal form has no deposit toggle or amount; the Take
   deposit bubble owns the amount. Half the first payment by default (depositPct); the amount typed in the bubble is kept on the proposal
   (ip.dep.amt, cents) when the QuickBooks invoice is made, and the close's step 1, the pay screen, the rest of the first payment, the
   short form and the agreement read it from there. Classic keeps the proposal's own toggle and amount (dlDepTarget). */
/** the default deposit on the new close: half the first payment (depositPct) */
function cfDepDef(array $v): int { $f = (int) $v['totals']['first']; return max(1, min($f, (int) round($f * dlConf()['depositPct'] / 100))); }
/** the deposit on the new close: the amount kept from the bubble, else the default; never more than the first payment */
function cfDepAmt(array $D, ?array $v = null): int { $v = $v ?? dlCloseVer($D); $a = (int) ($D['ip']['dep']['amt'] ?? 0); return $a > 0 ? min((int) $v['totals']['first'], $a) : cfDepDef($v); }
/** the amount typed in the bubble (dollars) as cents, or an error: more than $0 and at most the first payment */
function cfDepIn($x, int $first): array {
    $m = dlMoney($x); if ($m === null || !preg_match('/\d/', (string) $x)) return ['error' => 'Type the deposit amount.'];
    $c = (int) round($m * 100); if ($c < 1) return ['error' => 'The deposit is more than $0.'];
    if ($c > $first) return ['error' => 'The deposit is at most the first payment (' . dlUsd($first) . ').'];
    return ['amt' => $c];
}
/** the fields every template may use, added to ctVals (13 Dec): Scott's summary, 1.1 and 1.2, and the short form's */
function cfVals(array $D, array $ver, array $v): array {
    $e = cfExclOf($ver); $S = is_array($ver['simple'] ?? null) ? $ver['simple'] : null; $T = $ver['totals'];
    $v['exclusivity_yn'] = $e['on'] ? 'Yes' : 'No';
    $v['exclusive_category'] = $e['on'] ? ($e['cat'] !== '' ? $e['cat'] : '________________') : 'Not applicable';
    $v['exclusivity'] = $e['on'] ? 'Yes' . ($e['cat'] !== '' ? ', ' . $e['cat'] : '') : 'No';
    $I = $ver['intro'] ?? null;
    $v['monthly_fee'] = $I ? ctMoney((int) $I['amount']) . ' for the first ' . ((int) $I['n'] === 1 ? 'payment' : (int) $I['n'] . ' payments') . ', then ' . ctMoney((int) $T['period']) : ctMoney((int) $T['perMonth']);
    $B = [];
    if ($S) {
        if ($S['type'] !== '') $B[] = 'Type of sponsor: ' . $S['type'];
        if ((int) $S['tier'] > 0) { $B[] = 'Sponsorship tier: ' . cfTierName((int) $S['tier']); foreach (cfTierPerks((int) $S['tier']) as $p) $B[] = '• ' . $p; }
        if (trim((string) $S['perks']) !== '') $B[] = 'Additional perks: ' . trim((string) $S['perks']);
        $v['packages'] = trim($S['type'] . ((int) $S['tier'] > 0 ? ', ' . cfTierName((int) $S['tier']) : ''), ', ') ?: 'Sponsorship';
        $v['addons'] = trim((string) $S['perks']) !== '' ? trim((string) $S['perks']) : 'None';
    } else {
        $cat = []; foreach (dlConf()['catalog'] as $c) $cat[(string) $c['k']] = (string) ($c['text'] ?? '');
        foreach ($ver['lines'] as $l) $B[] = '• ' . ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'] . ($l['kind'] === 'ad' && trim($cat[(string) $l['k']] ?? '') !== '' ? ': ' . trim($cat[(string) $l['k']]) : '');
        /* 13 Dec 2026: a proposal made the old way (lines, no tier) names its lines on the short form, never "Package: None" (TOR Wellness Center) */
        if (in_array(trim((string) ($v['packages'] ?? '')), ['', 'None', 'none'], true) && $ver['lines']) $v['packages'] = implode(', ', array_map(fn($l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $ver['lines']));
    }
    $v['benefits'] = $B ? implode("\n", $B) : 'None';
    $add = $S ? trim((string) $S['notes']) : ''; $sp = trim((string) ($ver['special'] ?? ''));
    $v['added_terms'] = trim($add . ($add !== '' && $sp !== '' ? "\n" : '') . $sp) ?: 'None.';
    $v['deposit_today'] = cfDepToday($D);
    return $v;
}

/* ---- Scott's agreement as blocks: the signing page, the go-over view and the PDF read it the same way ---- */
/** [kind, a, b]: title, sec (1. SPONSORSHIP SUMMARY), sub (1.1 Peak Responsibilities ...), kv (a label and its value: "2.1 Financial
    Commitment and Payment." and its words, "Sponsor Business Name:" and its value), li (a bullet), p */
function cfBlocks(string $text): array {
    $B = [];
    foreach (explode("\n", $text) as $ln) {
        $t = trim($ln); if ($t === '') continue;
        if (in_array($t, ['PEAK PICKLEBALL', 'SPONSORSHIP AGREEMENT'], true)) { $B[] = ['title', $t]; continue; }
        if (preg_match('/^\d\. [A-Z][A-Z ,&]+$/', $t)) { $B[] = ['sec', $t]; continue; }
        if (preg_match('/^(\d\.\d{1,2} [^.]{2,80}\.)\s+(.+)$/', $t, $m)) { $B[] = ['kv', $m[1], $m[2]]; continue; }
        if (preg_match('/^\d\.\d{1,2} [^.]+$/', $t)) { $B[] = ['sub', $t]; continue; }
        if (preg_match('/^[•\-] ?(.*)$/u', $t, $m)) { $B[] = ['li', $m[1]]; continue; }
        if (preg_match('/^([A-Z][A-Za-z ,]{2,60}):\s*(.*)$/', $t, $m)) { $B[] = ['kv', $m[1] . ':', $m[2]]; continue; }
        $B[] = ['p', $t];
    }
    return $B;
}
function cfBlocksHtml(callable $h, array $B): string {
    $o = ''; $title = [];
    foreach ($B as $b) {
        if ($b[0] === 'title') { $title[] = $h($b[1]); continue; }
        if ($title) { $o .= '<h3 class="cftitle">' . implode('<br>', $title) . '</h3>'; $title = []; }
        $o .= match ($b[0]) { 'sec' => '<h3>' . $h($b[1]) . '</h3>', 'sub' => '<h4>' . $h($b[1]) . '</h4>', 'kv' => '<p><b>' . $h($b[1]) . '</b> ' . $h((string) $b[2]) . '</p>', 'li' => '<p class="li">• ' . $h($b[1]) . '</p>', default => '<p>' . $h($b[1]) . '</p>' };
    }
    if ($title) $o .= '<h3 class="cftitle">' . implode('<br>', $title) . '</h3>';
    return $o;
}
function cfHtml(callable $h, string $text): string { return cfBlocksHtml($h, cfBlocks($text)); }
/** the sections for the go-over view: 0 the opening, 1-3 (ticked), 4 (Acceptance) */
function cfSections(string $text): array {
    $S = [0 => []]; $n = 0;
    foreach (cfBlocks($text) as $b) { if ($b[0] === 'sec' && preg_match('/^(\d)\./', $b[1], $m)) $n = (int) $m[1]; $S[$n][] = $b; }
    return $S;
}
/** PDF blocks (ctPdf): the title lines are the PDF's own heading */
function cfPdfBody(string $text): array {
    $B = [];
    foreach (cfBlocks($text) as $b) {
        if ($b[0] === 'title') continue;
        if ($b[0] === 'sec') { $B[] = ['gap', 6]; $B[] = ['sec', $b[1]]; continue; }
        if ($b[0] === 'sub') { $B[] = ['gap', 3]; $B[] = ['b', $b[1]]; continue; }
        if ($b[0] === 'kv') { $B[] = ['kv', $b[1], (string) $b[2]]; continue; }
        if ($b[0] === 'li') { $B[] = ['p', '    • ' . $b[1]]; continue; }
        $B[] = ['p', $b[1]];
    }
    return $B;
}
/** the two signature blocks of Scott's section 4, Peak's (left in his layout) then the Sponsor's; $c null for the preview */
function cfPdfSigs(?array $c, array $f, string $peakName): array {
    $B = []; $B[] = ['gap', 10]; $B[] = ['b', 'ST4C HOLDINGS LLC dba PEAK PICKLEBALL'];
    $k = $c['counter'] ?? null;
    if ($k) { $im = ctPngDecode((string) @file_get_contents(dlDir() . '/' . $k['sig'])); if ($im) $B[] = ['img', $im]; }
    $B[] = ['kv', 'Printed Name:', $k ? (string) $k['name'] : ($peakName !== '' ? $peakName : '______________________________')];
    $B[] = ['kv', 'Title:', $k ? (string) $k['title'] : '______________________________'];
    if (!$k) $B[] = ['kv', 'Signature:', '______________________________'];
    $B[] = ['kv', 'Date:', $k ? date('F j, Y', (int) $k['at']) : '______________________________'];
    if ($k && !empty($k['auto'])) { $ad = $k['adopt']; $B[] = ['small', 'Signature adopted ' . date('F j, Y', (int) $ad['at']) . ' and applied automatically (adoption record ' . $ad['id'] . ', sent to ' . $ad['email'] . ', IP address ' . $ad['ip'] . ', ' . $ad['device'] . '). Authorized: “' . $ad['words'] . '”']; }
    elseif ($k) { $B[] = ['small', 'Countersigned online ' . date('F j, Y \a\t g:i a', (int) $k['at']) . ' (Colorado time) from IP address ' . $k['ip'] . ', ' . $k['device'] . '.']; if (ctSigHow($k) !== '') $B[] = ['small', ctSigHow($k)]; }
    elseif ($c && !empty($c['signed'])) $B[] = ['small', 'Sent for Peak Pickleball by ' . $c['by'] . ' on ' . date('F j, Y', (int) $c['at']) . '.'];
    $s = $c['signed'] ?? null; $B[] = ['gap', 10]; $B[] = ['b', 'SPONSOR'];
    $B[] = ['kv', 'Business Name:', (string) (($s['fields']['legal_name'] ?? '') ?: ($f['legal_name'] ?? '') ?: '______________________________')];
    if ($s) { $im = ctPngDecode((string) @file_get_contents(dlDir() . '/' . $s['sig'])); if ($im) $B[] = ['img', $im]; }
    $B[] = ['kv', 'Printed Name:', $s ? (string) $s['typed'] : ((string) ($f['signer_name'] ?? '') ?: '______________________________')];
    $B[] = ['kv', 'Title:', $s ? (string) $s['fields']['signer_title'] : ((string) ($f['signer_title'] ?? '') ?: '______________________________')];
    if (!$s) $B[] = ['kv', 'Signature:', '______________________________'];
    $B[] = ['kv', 'Date:', $s ? date('F j, Y', (int) $s['at']) : '______________________________'];
    if ($s) { $B[] = ['small', 'Signed online by ' . $s['typed'] . ' (' . ($c['to'] ?? '') . ') ' . date('F j, Y \a\t g:i a', (int) $s['at']) . ' (Colorado time) from IP address ' . $s['ip'] . ', ' . $s['device'] . '.']; if (ctSigHow($s) !== '') $B[] = ['small', ctSigHow($s)]; }
    else $B[] = ['small', 'Signed online: the date, time, IP address and device are added when they sign.'];
    if ($s && !empty($s['logo'])) $B[] = ['small', 'A logo for signage came with the signature (' . ($s['logoName'] ?: strtoupper(pathinfo($s['logo'], PATHINFO_EXTENSION)) . ' file') . ').'];
    return $B;
}

/* ---- the in-person step: three bubbles ---- */
/** each bubble's state (open | wait | done | skip), the ticks, the short form, finished */
function cfIp(array $D): array {
    $I = is_array($D['ip'] ?? null) ? $D['ip'] : [];
    $P = array_values(array_filter((array) ($D['pays'] ?? []), fn($p) => (int) ($p['amount'] ?? 0) > 0)); $paid = array_sum(array_column($P, 'amount'));
    $dep = ['k' => 'dep', 'paid' => $paid, 'skip' => $I['dep']['skip'] ?? null, 'amt' => cfDepAmt($D), 'def' => cfDepDef(dlCloseVer($D)), 'set' => (int) ($I['dep']['amt'] ?? 0) > 0];
    $dep['state'] = $paid > 0 || !empty($D['pay']['paid']) ? 'done' : (!empty($I['dep']['skip']) ? 'skip' : (!empty($D['dpay']['inv']) && empty($D['dpay']['paid']) ? 'wait' : 'open'));
    if ($P) $dep['pays'] = array_map(fn($p) => ['amount' => (int) $p['amount'], 'how' => (string) ($p['how'] ?? ''), 'day' => dlPayDay($p)], $P);
    $T = (array) ($I['over']['ticks'] ?? []); $ticks = [];
    foreach ([1, 2, 3] as $n) if (!empty($T[$n]) || !empty($T[(string) $n])) { $x = $T[$n] ?? $T[(string) $n]; $ticks[$n] = ['at' => (int) $x['at'], 'by' => (string) $x['by'], 'device' => (string) ($x['device'] ?? '')]; }
    $over = ['k' => 'over', 'ticks' => (object) $ticks, 'n' => count($ticks), 'skip' => $I['over']['skip'] ?? null];
    $over['state'] = count($ticks) === 3 ? 'done' : (!empty($I['over']['skip']) ? 'skip' : 'open');
    $sg = $I['sf']['signed'] ?? null; $sf = ['k' => 'sf', 'skip' => $I['sf']['skip'] ?? null];
    if ($sg) $sf['signed'] = ['name' => (string) $sg['name'], 'title' => (string) $sg['title'], 'email' => (string) $sg['email'], 'legal' => (string) ($sg['legal'] ?? ''), 'at' => (int) $sg['at'], 'by' => (string) $sg['by'], 'device' => (string) ($sg['device'] ?? ''), 'pdf' => !empty($sg['pdf']) && is_file(dlDir() . '/' . $sg['pdf'])];
    $sf['state'] = $sg ? 'done' : (!empty($I['sf']['skip']) ? 'skip' : 'open');
    $fin = in_array($dep['state'], ['done', 'skip'], true) && in_array($over['state'], ['done', 'skip'], true) && in_array($sf['state'], ['done', 'skip'], true);
    return ['dep' => $dep, 'over' => $over, 'sf' => $sf, 'finished' => $fin, 'done' => $I['done'] ?? null, 'started' => (int) ($I['start'] ?? 0)];
}
/** the step finished (every bubble done or skipped): kept once with when and who; the welcome goes at once (the automatic run), the agreement 30 minutes after */
function cfMaybeFinish(string $did, string $by): bool {
    $fin = dlLock(function () use ($did, $by) {
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did] ?? null; if (!$D || !empty($D['off']) || !empty($D['signed']) || !empty($D['ip']['done'])) return false;
        if (cfFlow($D) !== 'new' || !cfIp($D)['finished']) return false;
        $all['deals'][$did]['ip']['done'] = ['at' => ctNow(), 'by' => $by]; if (!dlW('deals.json', $all)) return false;
        $I = cfIp($all['deals'][$did]); dlLog(['t' => 'ip-done', 'did' => $did, 'by' => $by, 'dep' => $I['dep']['state'], 'over' => $I['over']['state'], 'sf' => $I['sf']['state'], 'rule' => CF_RULE]);
        return true;
    });
    if ($fin) { try { acKick(true); } catch (Throwable $e) { error_log('peak in-person kick: ' . $e->getMessage()); } }
    return $fin;
}
/** may this person work the in-person step (the proposal's maker, Matthew and Brandon, the admins), never J.A.R.V.I.S. or Claude Check */
function cfGuard(string $did, string $me, string $role): array {
    if (defined('DESK_VIA')) return ['error' => 'The in-person step stays with the people on the desk.', 'code' => 403];
    if ($me === 'Claude Check') return ['error' => 'This account only looks, so nothing is saved.', 'code' => 403];
    $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
    if (!acMay($D, $me, $role)) return ['error' => 'Only who made this proposal, Matthew or Brandon works it.', 'code' => 403];
    if (!empty($D['signed'])) return ['error' => 'It is signed already.', 'code' => 409];
    if (cfFlow($D) !== 'new') return ['error' => 'This proposal uses the classic close.', 'code' => 409];
    if (!empty($D['ip']['done'])) return ['error' => 'The in-person step is finished: the welcome and the agreement go by themselves.', 'code' => 409];
    return ['D' => $D];
}
/** a bubble: skip | unskip (dep, over, sf), tick | untick (over, n 1-3) */
function cfStep(array $b, string $me, string $role): array {
    $did = (string) ($b['did'] ?? ''); $g = cfGuard($did, $me, $role); if (isset($g['error'])) return $g;
    $what = (string) ($b['what'] ?? ''); $do = (string) ($b['do'] ?? ''); $n = (int) ($b['n'] ?? 0);
    if (!isset(CF_STEPS[$what])) return ['error' => 'Which bubble?'];
    if (!in_array($do, ['skip', 'unskip', 'tick', 'untick'], true) || (in_array($do, ['tick', 'untick'], true) && ($what !== 'over' || $n < 1 || $n > 3))) return ['error' => 'What to do?'];
    $tv = 0; if ($do === 'tick') { $A = ctAll(); $tpl = ctTpl($A, null, 'full'); if ($tpl['placeholder']) return ['error' => CF_FULL_WAIT, 'code' => 409]; $tv = (int) $tpl['v']; }
    $res = dlLock(function () use ($did, $what, $do, $n, $me, $tv) {
        $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did])) return ['error' => 'No such proposal.', 'code' => 404];
        $I = is_array($all['deals'][$did]['ip'] ?? null) ? $all['deals'][$did]['ip'] : []; if (!empty($I['done'])) return ['error' => 'The in-person step is finished.', 'code' => 409];
        $st = cfIp($all['deals'][$did])[$what]['state'];
        if ($do === 'skip') { if ($st === 'done') return ['error' => 'That one is done already.', 'code' => 409]; $I[$what]['skip'] = ['by' => $me, 'at' => ctNow()]; }
        elseif ($do === 'unskip') { unset($I[$what]['skip']); }
        elseif ($do === 'tick') { unset($I['over']['skip']); $I['over']['ticks'][$n] = ['at' => ctNow(), 'by' => $me, 'device' => dlDevice(), 'ip' => (string) ($_SERVER['REMOTE_ADDR'] ?? ''), 'tv' => $tv, 'sec' => CF_SECTIONS[$n]]; }
        else unset($I['over']['ticks'][$n], $I['over']['ticks'][(string) $n]);
        $I['start'] = (int) ($I['start'] ?? 0) ?: ctNow(); $all['deals'][$did]['ip'] = $I;
        if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'ip-' . $do, 'did' => $did, 'what' => $what, 'n' => $n, 'by' => $me]); return ['ok' => true];
    });
    if (empty($res['ok'])) return $res;
    $fin = cfMaybeFinish($did, $me); $D = dlAll()[$did];
    return ['ok' => true, 'ip' => cfIp($D), 'finished' => $fin || !empty($D['ip']['done'])];
}
/** the proposal's Use the classic close (on: Classic for this one; off: back to the setting) */
function cfFlowSet(array $b, string $me, string $role): array {
    $did = (string) ($b['did'] ?? ''); if (defined('DESK_VIA')) return ['error' => 'That stays with the people on the desk.', 'code' => 403];
    $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
    if (!acMay($D, $me, $role)) return ['error' => 'Only who made this proposal, Matthew or Brandon changes that.', 'code' => 403];
    if (!empty($D['signed'])) return ['error' => 'It is signed already.', 'code' => 409];
    if (!empty($D['ip']['done'])) return ['error' => 'The in-person step is finished: it stays on the new close.', 'code' => 409];
    if (dlCustom($D)) return ['error' => 'This proposal has an agreement of its own.', 'code' => 409];
    $on = !empty($b['classic']);
    return dlLock(function () use ($did, $on, $me) {
        $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did])) return ['error' => 'No such proposal.', 'code' => 404];
        if ($on) $all['deals'][$did]['flow'] = ['k' => 'classic', 'by' => $me, 'at' => time()]; else unset($all['deals'][$did]['flow']);
        if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'flow-proposal', 'did' => $did, 'classic' => $on, 'by' => $me]);
        return ['ok' => true, 'flow' => cfFlow($all['deals'][$did])];
    });
}
/** the go-over view and the short form for a tablet: Scott's agreement filled from the proposal, by section; the short form as it would be signed */
function cfPrep(array $b, string $me, string $role): array {
    $did = (string) ($b['did'] ?? ''); $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
    $R = recs('sponsor')[$D['id']] ?? ['id' => $D['id'], 'name' => $D['company']]; $A = ctAll(); $conf = ctConf($A); $f = acFields($D, $R); $ver = dlLast($D); $now = ctNow();
    $h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
    $tpl = ctTpl($A, null, 'full'); $secs = [];
    if (!$tpl['placeholder']) foreach (cfSections(ctMerge((string) $tpl['text'], ctVals($D, $ver, $f, $conf, $now))) as $n => $B) $secs[] = ['n' => $n, 'title' => CF_SECTIONS[$n] ?? '', 'html' => cfBlocksHtml($h, $B)];
    $sf = cfSf($A);
    return ['ok' => true, 'did' => $did, 'ip' => cfIp($D), 'full' => ['v' => (int) $tpl['v'], 'block' => $tpl['placeholder'] ? CF_FULL_WAIT : '', 'sections' => $secs],
        'sf' => ['v' => (int) $sf['v'], 'draft' => $sf['draft'], 'block' => $sf['draft'] ? CF_SF_WAIT : '', 'text' => $sf['v'] ? ctMerge(cfSfBody((string) $sf['text']), ctVals($D, $ver, $f, $conf, $now)) : ''],
        'fields' => ['legal_name' => $f['legal_name'], 'signer_name' => $f['signer_name'], 'signer_title' => $f['signer_title'], 'email' => $f['email']], 'company' => (string) $D['company']];
}
/** Sign simplified version (the tablet, as dlSign: business name, name, title, email, a drawn signature, I agree); the PDF kept like a signed contract's */
function cfSfSign(array $b, string $me, string $role): array {
    $did = (string) ($b['did'] ?? ''); $g = cfGuard($did, $me, $role); if (isset($g['error'])) return $g; $D = $g['D'];
    $A = ctAll(); $sf = cfSf($A); if ($sf['draft']) return ['error' => CF_SF_WAIT, 'code' => 409];
    if ((int) ($b['sv'] ?? 0) !== (int) $sf['v']) return ['error' => 'The short form changed while this was open. Show them the new one.', 'code' => 409];
    $legal = clean($b['legal'] ?? '', 160); $name = clean($b['name'] ?? '', 100); $title = clean($b['title'] ?? '', 100); $email = strtolower(clean($b['email'] ?? '', 160));
    if ($legal === '') return ['error' => 'Type the business name.']; if ($name === '') return ['error' => 'Type the signer’s name.']; if ($title === '') return ['error' => 'Type the signer’s title.'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return ['error' => 'Type the signer’s email.'];
    if (empty($b['agree'])) return ['error' => 'Tick that they agree.'];
    $png = ctSigOk((string) ($b['sig'] ?? '')); if ($png === null || ctSigBlank($png)) return ['error' => 'Sign in the box first.'];
    $v = dlLast($D); $a = $v['appr'] ?? null; if ($a && $a['state'] !== 'ok') return ['error' => $a['state'] === 'no' ? 'Matthew declined this price. Change the proposal first.' : 'This proposal needs Matthew’s OK on the price first.', 'code' => 409];
    $R = recs('sponsor')[$D['id']] ?? ['id' => $D['id'], 'name' => $D['company']]; $f = acFields($D, $R);
    $f['legal_name'] = $legal; $f['signer_name'] = $name; $f['signer_title'] = $title; $f['email'] = $email; $now = ctNow();
    $text = ctMerge(cfSfBody((string) $sf['text']), ctVals($D, $v, $f, ctConf($A), $now));
    $res = dlLock(function () use ($did, $png, $text, $legal, $name, $title, $email, $me, $now, $sf, $v, $b) {
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did] ?? null; if (!$D) return ['error' => 'No such proposal.', 'code' => 404];
        if (!empty($D['ip']['done']) || !empty($D['ip']['sf']['signed'])) return ['error' => 'It is signed already.', 'code' => 409];
        if ((int) dlLast($D)['v'] !== (int) $v['v']) return ['error' => 'The proposal changed while this was open.', 'code' => 409];
        $sfn = 'sfsig-' . $did . '.png'; $t = dlDir() . '/' . $sfn . '.tmp'; if (file_put_contents($t, $png) === false) return ['error' => 'Not saved.', 'code' => 500]; @chmod($t, 0600); rename($t, dlDir() . '/' . $sfn);
        $rec = ['legal' => $legal, 'name' => $name, 'title' => $title, 'email' => $email, 'at' => $now, 'by' => $me, 'ip' => (string) ($_SERVER['REMOTE_ADDR'] ?? ''), 'ua' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300),
            'device' => dlDevice(), 'method' => in_array((string) ($b['method'] ?? ''), ['drawn', 'typed'], true) ? (string) $b['method'] : 'drawn', 'consent' => CF_SF_CONSENT, 'sig' => $sfn, 'text' => $text, 'th' => substr(hash('sha256', $text), 0, 16), 'sv' => (int) $sf['v'], 'v' => (int) $v['v']];
        $B = ctPdfHead($legal, 'Signed in person · proposal ' . $did . ' version ' . $v['v'] . ' · short form version ' . $sf['v'], 'SPONSORSHIP COMMITMENT (SHORT FORM)', 'Date signed: ' . date('F j, Y', $now));   /* 16 Dec 2026: the date at the top */
        foreach (ctPdfBody((string) preg_replace('/^PEAK PICKLEBALL\nSPONSORSHIP COMMITMENT \(SHORT FORM\)\n*/', '', $text)) as $bk) $B[] = $bk;
        $B[] = ['h2', 'Signed']; $B[] = ['b', 'For the Sponsor: ' . $legal]; $im = ctPngDecode($png); if ($im) $B[] = ['img', $im];
        $B[] = ['p', $name . ', ' . $title . ' · ' . $email]; $B[] = ['small', 'Ticked: “' . CF_SF_CONSENT . '”']; if (ctSigHow($rec) !== '') $B[] = ['small', ctSigHow($rec)];
        $B[] = ['small', 'Signed in person on ' . date('F j, Y \a\t g:i a', $now) . ' (Colorado time) on ' . $rec['device'] . ', with ' . $me . ' signed in to Peak’s sponsor desk for Peak Pickleball.'];
        $pf = 'shortform-' . $did . '.pdf'; $t = dlDir() . '/' . $pf . '.tmp';
        if (file_put_contents($t, ctPdf($B, 'Peak Pickleball sponsorship commitment (short form) · ' . $legal, 'Short form · ' . $did)) !== false) { @chmod($t, 0600); rename($t, dlDir() . '/' . $pf); $rec['pdf'] = $pf; }
        $all['deals'][$did]['ip']['sf'] = ['signed' => $rec]; $all['deals'][$did]['ip']['start'] = (int) ($all['deals'][$did]['ip']['start'] ?? 0) ?: $now;
        /* what they typed fills the agreement's details where nothing was saved yet (the agreement goes to this email) */
        $ctf = (array) ($all['deals'][$did]['ctf'] ?? []); foreach (['legal_name' => $legal, 'signer_name' => $name, 'signer_title' => $title, 'email' => $email] as $k => $x) if (trim((string) ($ctf[$k] ?? '')) === '') $ctf[$k] = $x;
        $all['deals'][$did]['ctf'] = $ctf + ['by' => $me, 'at' => time()];
        if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'ip-sf-signed', 'did' => $did, 'by' => $me, 'signer' => $name, 'email' => $email, 'sv' => (int) $sf['v']]);
        return ['ok' => true];
    });
    if (empty($res['ok'])) return $res;
    $fin = cfMaybeFinish($did, $me); $D = dlAll()[$did];
    return ['ok' => true, 'ip' => cfIp($D), 'finished' => $fin || !empty($D['ip']['done'])];
}
function cfSfPdfOut(string $did): void {
    $D = dlAll()[$did] ?? null; $f = (string) ($D['ip']['sf']['signed']['pdf'] ?? '');
    if ($f === '' || !is_file(dlDir() . '/' . $f)) { http_response_code(404); header('Content-Type: text/plain'); echo 'Not found.'; exit; }
    ctStream(dlDir() . '/' . $f, 'Peak-short-form-' . preg_replace('/[^a-z0-9]+/i', '-', (string) $D['company']));
}
/** the in-person step on the page (no file names, no IP address, no browser string) */
function cfIpOut(array $D): array { return cfIp($D); }

/* ---- the automatic welcome and agreement in the new close (desk-auto.php acDeal sends a new-close proposal here) ---- */
function cfDeal(string $did, bool $qb): string {
    $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off']) || !empty($D['signed']) || !empty($D['auto']['sent']['agree'])) return 'none';
    $I = cfIp($D);
    if (!$I['finished'] && $I['dep']['state'] === 'wait' && $qb && !empty(qbOut(false)['on'])) { qbCheckPaid($did, 'automatic', true); $D = dlAll()[$did] ?? $D; $I = cfIp($D); }   /* a QuickBooks deposit paid since: the bubble is done */
    if (!$I['finished']) return 'wait';
    if (empty($D['ip']['done'])) { cfMaybeFinish($did, 'automatic'); $D = dlAll()[$did] ?? $D; if (empty($D['ip']['done'])) return 'wait'; }
    $R = recs('sponsor')[$D['id']] ?? null; if (!$R || !empty($R['off'])) return acStop($D, 'the company is off the desk', 'welcome');
    $a = dlLast($D)['appr'] ?? null;
    if ($a && $a['state'] === 'wait') return acStop($D, 'the price is below the floor and waits for Matthew’s OK', 'welcome');
    if ($a && $a['state'] === 'no') return acStop($D, 'Matthew declined this price', 'welcome');
    if (!dmConf()['on']) return acStop($D, 'desk emails are off', 'welcome');
    return acSteps($D, $R, $did, CF_GAP, 'full', CF_VIA, CF_RULE, 'after the in-person step');
}

/* ---- the server side: Scott's agreement and the short form into contracts.json (php desk.php cfload full|sf <file> --go "<words>") ---- */
function cfLoad(string $what, string $file, string $go): array {
    if (!in_array($what, ['full', 'sf'], true)) return ['error' => 'cfload full|sf <file> --go "<Matthew\'s words>"'];
    if (mb_strlen($go) < 3) return ['error' => 'needs Matthew\'s words: --go "<what he said>"'];
    $t = trim(str_replace(["\r\n", "\r"], "\n", (string) @file_get_contents($file))); if ($t === '') return ['error' => 'no text in ' . $file];
    if ($what === 'full') { $why = ctTplCheck($t); if ($why !== '') return ['error' => $why]; return ctTplSave(['text' => $t, 'src' => 'txt', 'name' => basename($file), 'kind' => 'full', 'go' => $go], 'Matthew Sharpe (server)'); }
    if (preg_match_all('/\{([^{}\n]{1,60})\}/', $t, $m)) foreach ($m[1] as $f) if (!in_array($f, CT_FIELDS, true)) return ['error' => '{' . $f . '} is not one of the fields'];
    return dlLock(function () use ($t, $file, $go) {
        $A = ctAll(); $cur = cfSf($A); if ($cur['v'] && (string) $cur['text'] === $t) return ['ok' => true, 'v' => (int) $cur['v'], 'same' => true];
        $v = (int) $cur['v'] + 1; $A['sf'][] = ['v' => $v, 'text' => $t, 'by' => 'Matthew Sharpe (server)', 'at' => ctNow(), 'src' => 'txt', 'name' => basename($file), 'go' => mb_substr($go, 0, 300)];
        if (!ctSave($A)) return ['error' => 'Not saved.'];
        dlLog(['t' => 'sf-template', 'v' => $v, 'draft' => cfSfDraft($t), 'go' => mb_substr($go, 0, 300)]); return ['ok' => true, 'v' => $v, 'draft' => cfSfDraft($t)];
    });
}

/* ---- the actions (desk.php) ---- */
const CF_ACTIONS = ['cfstep', 'cfprep', 'cfsign', 'cfflow', 'cfsfpdf'];
function cfAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (!in_array($ROLE, ['admin', 'seller'], true) && !prMakes($ME, $ROLE)) fail('Proposals are for the sellers and admins.', 403);
    if ($action === 'cfsfpdf') cfSfPdfOut((string) ($_GET['did'] ?? ''));
    if (!$isPost) fail('POST required', 405);
    if ($action !== 'cfprep') { $D0 = dlAll()[(string) ($body['did'] ?? '')] ?? null;
        if ($D0 && !prAll($ME, $ROLE) && !prMaker($D0, $ME)) fail('This proposal is ' . first2((string) ($D0['by'] ?? '')) . '’s: you can see it, not change it.', 403); }
    $x = match ($action) { 'cfstep' => cfStep($body, $ME, $ROLE), 'cfprep' => cfPrep($body, $ME, $ROLE), 'cfsign' => cfSfSign($body, $ME, $ROLE), 'cfflow' => cfFlowSet($body, $ME, $ROLE), default => ['error' => 'Unknown action.', 'code' => 404] };
    if (isset($x['error'])) fail((string) $x['error'], (int) ($x['code'] ?? 400));
    unset($x['code']); return $x;
}
