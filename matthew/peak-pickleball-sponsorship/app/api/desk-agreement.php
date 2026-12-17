<?php
/* My agreements (17 Dec 2026, Matthew: "build it so that it can be easily signed by scott and returned to me to be signed similiarlly to how we
   handle the contracts for sponsors"). Matthew's own services agreement with Peak Pickleball (ST4C Holdings, LLC): Matthew Sharpe, doing
   business as Traverse Platforms, and his weekly fee. His contract and his pay, so it is NOT a Peak desk contract: it is never in
   contracts.json, never on Contracts, the Peak home of anyone but Matthew, Waypoint, Claude Check, See someone's home or J.A.R.V.I.S.
   The order, as with a sponsor's agreement:
     1. the agreement goes in once, from the server (php desk.php agrnew < the .md): its exact words, their SHA-256, and Scott's private link
        (a 64-character random token, AG_DAYS to sign). Nothing is emailed: Matthew forwards the link himself.
     2. Scott opens https://traverseplatforms.com/sign-agreement/?t=<token> (api/agreement-sign.php): the whole agreement, his name and title
        (prefilled, editable), a signature (17 Dec, Matthew: "allow him to have an esign option as well instead of just signing with finger"):
        Type it for me (his typed name in a script font, Great Vibes, self-hosted) or Draw it (finger or mouse), "I agree to sign
        electronically", Sign. Kept: the time (Colorado), his IP address, his device and browser (Traverse's privacy policy, as for sponsors),
        how he signed (typed or drawn) and the SHA-256 of the words he saw; a page opened on older words is refused. Then the link is read
        only: his signed copy, and the PDF once both have signed. Matthew hears it from J.A.R.V.I.S. (his own main thread); not by email:
        Peak staff mail goes through Peak Partnerships, a shared mailbox others read.
     3. Matthew opens My agreements on his own Peak home (agreement/, this file's actions): Scott's signature, his own (typed or drawn),
        Countersign. Never before Scott; the words must still be the ones Scott signed.
     4. The PDF: both signatures and dates in Section 7's table, the fingerprint, and a signing record page (who, when, IP, device, typed or
        drawn). Both download it (Scott from his link, Matthew from his page). "Send copy to Scott" (after both signed) emails Scott the link
        from Matthew's own Peak mailbox only when Matthew presses it on his page; nothing sends by itself.
   Where it lives: beside public_html, in its own folder (matthew-agreements/, 0700, not peak-desk-data/), so no desk tool that reads the
   desk's data reaches it. Who: Matthew's own sign-in (agMay: inIsOwner, not looking through someone's eyes, not J.A.R.V.I.S.); everyone else
   403, no tile. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const AG_ACTIONS = ['agr', 'agrsign', 'agrpdf', 'agrsend'];
const AG_OWNER = 'Matthew Sharpe';
const AG_DAYS = 30;                       /* Scott's link: days to sign; once he has signed it stays open, read only */
const AG_BASE = 'https://traverseplatforms.com/sign-agreement/';
const AG_AGREE = 'I agree to sign electronically. My typed name and the signature above (drawn or typed) are my signature on this agreement.';

function agDir(): string {
    $e = bkTest() ? (string) getenv('AG_DATA') : '';
    $d = $e !== '' ? $e : dirname(DATA_DIR) . '/matthew-agreements';
    if (!is_dir($d)) { @mkdir($d, 0700, true); @chmod($d, 0700); }
    return $d;
}
function agBase(): string { $e = bkTest() ? (string) getenv('AG_SIGN_BASE') : ''; return $e !== '' ? $e : AG_BASE; }
function agNow(): int { return bkNow(); }
function agAll(): array { $j = json_decode((string) @file_get_contents(agDir() . '/agreements.json'), true); return is_array($j) && is_array($j['a'] ?? null) ? $j : ['a' => []]; }
function agSave(array $A): bool {
    $f = agDir() . '/agreements.json'; $t = $f . '.tmp';
    if (file_put_contents($t, json_encode($A, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)) === false) return false;
    @chmod($t, 0600); return rename($t, $f);
}
/** one writer at a time */
function agLock(callable $fn) {
    $h = fopen(agDir() . '/agreements.lock', 'c'); if (!$h) return $fn(); flock($h, LOCK_EX);
    try { return $fn(); } finally { flock($h, LOCK_UN); fclose($h); }
}
/** Matthew's own sign-in, not looking through someone's eyes, not J.A.R.V.I.S. */
function agMay(string $real, string $me): bool {
    return function_exists('inIsOwner') && inIsOwner($real) && strcasecmp(trim($me), AG_OWNER) === 0 && strcasecmp($real, $me) === 0 && !defined('DESK_VIEWER') && !defined('DESK_VIA');
}
function agState(array $r): string {
    if (!empty($r['void'])) return 'void';
    if (!empty($r['matthew'])) return 'final';
    if (!empty($r['scott'])) return 'countersign';
    return (int) $r['exp'] < agNow() ? 'expired' : 'open';
}
function agUrl(array $r): string { return agBase() . '?t=' . $r['tok']; }
function agFind(string $tok): ?array {
    if (!preg_match('/^[a-f0-9]{64}$/', $tok)) return null;
    foreach (agAll()['a'] as $r) if (hash_equals((string) $r['tok'], $tok)) return $r;
    return null;
}
/** the newest agreement (Matthew's page shows it) */
function agLatest(): ?array { $b = null; foreach (agAll()['a'] as $r) if (!$b || !empty($b['void']) || (empty($r['void']) && (int) $r['at'] >= (int) $b['at'])) $b = $r; return $b; }   /* a replaced one only when nothing else */
function agTh(string $text): string { return hash('sha256', $text); }

/* ---- the words: the markdown as written, read for headings, tables, lists and **bold** ---- */
/** blocks: ['h1', t] ['h2', t] ['p', t] ['li', t] ['table', [header cells], [[cells]...]] */
function agBlocks(string $text): array {
    $B = []; $L = explode("\n", str_replace(["\r\n", "\r"], "\n", $text)); $n = count($L);
    for ($i = 0; $i < $n; $i++) {
        $t = rtrim($L[$i]); if (trim($t) === '') continue;
        if (str_starts_with($t, '|')) {
            $rows = []; while ($i < $n && str_starts_with(rtrim($L[$i]), '|')) { $rows[] = rtrim($L[$i]); $i++; } $i--;
            $cells = fn($s) => array_map('trim', explode('|', trim(trim($s), '|')));
            $head = $cells($rows[0]); $body = [];
            foreach (array_slice($rows, 1) as $r) { $c = $cells($r); if (preg_match('/^:?-{3,}:?$/', $c[0] ?? '')) continue; $body[] = $c; }
            $B[] = ['table', $head, $body]; continue;
        }
        if (str_starts_with($t, '## ')) { $B[] = ['h2', substr($t, 3)]; continue; }
        if (str_starts_with($t, '# ')) { $B[] = ['h1', substr($t, 2)]; continue; }
        if (preg_match('/^\d{1,2}\. \S/', $t)) { $B[] = ['li', $t]; continue; }
        $B[] = ['p', $t];
    }
    return $B;
}
/** the signature table (Section 7): its header names both parties and it has a Signature row */
function agIsSigTable(array $head, array $body): bool { foreach ($body as $r) if (strcasecmp((string) ($r[0] ?? ''), 'Signature') === 0) return count($head) >= 3; return false; }
/** who signs, from Section 7's table: ['peak' => [org, name, title, email], 'trav' => [...]] */
function agParties(string $text): array {
    $P = ['peak' => ['org' => 'Peak Pickleball', 'name' => 'Scott Wilson', 'title' => 'Owner', 'email' => ''], 'trav' => ['org' => 'Traverse Platforms', 'name' => AG_OWNER, 'title' => '', 'email' => '']];
    foreach (agBlocks($text) as $b) { if ($b[0] !== 'table' || !agIsSigTable($b[1], $b[2])) continue;
        $P['peak']['org'] = (string) $b[1][1]; $P['trav']['org'] = (string) $b[1][2];
        foreach ($b[2] as $r) { $k = strtolower((string) $r[0]);
            foreach (['peak' => 1, 'trav' => 2] as $who => $col) { $v = trim((string) ($r[$col] ?? ''));
                if ($k === 'signed by' && $v !== '') { $p = strpos($v, ', '); $P[$who]['name'] = $p === false ? $v : substr($v, 0, $p); $P[$who]['title'] = $p === false ? '' : substr($v, $p + 2); }
                if (str_starts_with($k, 'email') && filter_var($v, FILTER_VALIDATE_EMAIL)) $P[$who]['email'] = strtolower($v); } } }
    return $P;
}
function agDay(int $t): string { return date('F j, Y', $t); }
function agWhen(int $t): string { return date('F j, Y \a\t g:i a', $t) . ' (Colorado time)'; }
function agSigData(array $s): string { $f = agDir() . '/' . basename((string) ($s['sig'] ?? '')); return is_file($f) ? 'data:image/png;base64,' . base64_encode((string) file_get_contents($f)) : ''; }
/** inline: escaped, then **bold** */
function agInline(callable $h, string $s): string { return (string) preg_replace('/\*\*(.+?)\*\*/u', '<b>$1</b>', $h($s)); }
/** the agreement as HTML (the signing page and Matthew's page): every word as written; Section 7's Signature and Date rows filled from the
    signing records (the signature as signed, typed or drawn; the day signed) */
function agHtml(callable $h, array $r): string {
    $o = '';
    foreach (agBlocks((string) $r['text']) as $b) {
        if ($b[0] === 'h1') { $o .= '<h3 class="t1">' . agInline($h, $b[1]) . '</h3>'; continue; }
        if ($b[0] === 'h2') { $o .= '<h3>' . agInline($h, $b[1]) . '</h3>'; continue; }
        if ($b[0] === 'li') { $o .= '<p class="li">' . agInline($h, $b[1]) . '</p>'; continue; }
        if ($b[0] === 'p') { $o .= '<p>' . agInline($h, $b[1]) . '</p>'; continue; }
        $sig = agIsSigTable($b[1], $b[2]);
        $o .= '<div class="tw"><table' . ($sig ? ' class="sigt" data-sigtable="1"' : '') . '><thead><tr>';
        foreach ($b[1] as $c) $o .= '<th scope="col">' . agInline($h, $c) . '</th>';
        $o .= '</tr></thead><tbody>';
        foreach ($b[2] as $row) {
            $k = strtolower((string) ($row[0] ?? '')); $o .= '<tr>';
            foreach ($row as $ci => $c) {
                $who = $ci === 1 ? 'scott' : ($ci === 2 ? 'matthew' : ''); $s = $who !== '' ? ($r[$who] ?? null) : null;
                if ($sig && $who !== '' && $k === 'signature') { $u = is_array($s) ? agSigData($s) : '';
                    $o .= '<td data-sig="' . $who . '">' . ($u !== '' ? '<img class="sig" alt="Signature of ' . $h($s['typed']) . '" src="' . $h($u) . '">' : '<span class="soft">Not signed yet</span>') . '</td>'; continue; }
                if ($sig && $who !== '' && $k === 'date signed') { $o .= '<td data-date="' . $who . '">' . (is_array($s) ? $h(agDay((int) $s['at'])) : '') . '</td>'; continue; }
                if ($sig && $who !== '' && $k === 'signed by' && is_array($s)) { $o .= '<td>' . $h($s['typed'] . ($s['title'] !== '' ? ', ' . $s['title'] : '')) . '</td>'; continue; }
                $o .= $ci === 0 && $sig ? '<th scope="row">' . agInline($h, $c) . '</th>' : '<td>' . agInline($h, $c) . '</td>';
            }
            $o .= '</tr>';
        }
        $o .= '</tbody></table></div>';
    }
    return $o;
}

/* ---- making the agreement (the server only: php desk.php agrnew < file.md) ---- */
/** a new agreement with its own link. Refused while one is out (unless $replace: the old link stops working), and always once Scott signed one */
function agNew(string $text, string $src, string $by, bool $replace = false): array {
    $text = str_replace(["\r\n", "\r"], "\n", $text);
    if (mb_strlen(trim($text)) < 200 || !preg_match('/^# /m', $text)) return ['ok' => false, 'error' => 'that does not look like the agreement (no "# " title)'];
    $P = agParties($text); if ($P['peak']['email'] === '') return ['ok' => false, 'error' => 'Section 7 has no email for Peak'];
    return agLock(function () use ($text, $src, $by, $replace, $P) {
        $A = agAll();
        foreach ($A['a'] as $id => $r) { $st = agState($r);
            if (in_array($st, ['countersign', 'final'], true)) return ['ok' => false, 'error' => 'an agreement is already signed (' . $id . '); a new one is not made over it'];
            if ($st === 'open' && !$replace) return ['ok' => false, 'error' => 'an agreement is already out (' . $id . '); add --replace to stop its link and make a new one'];
            if ($st === 'open') { $A['a'][$id]['void'] = ['at' => agNow(), 'by' => $by]; } }
        $title = preg_match('/^# (.+)$/m', $text, $m) ? trim($m[1]) : 'Services agreement';
        $id = 'a' . bin2hex(random_bytes(5)); $now = agNow();
        $A['a'][$id] = ['id' => $id, 'title' => $title, 'src' => basename($src), 'text' => $text, 'th' => agTh($text), 'tok' => bin2hex(random_bytes(32)),
            'at' => $now, 'exp' => $now + AG_DAYS * 86400, 'by' => $by, 'parties' => $P, 'views' => [], 'scott' => null, 'matthew' => null, 'pdf' => '', 'copy' => null];
        if (!agSave($A)) return ['ok' => false, 'error' => 'not saved'];
        return ['ok' => true, 'id' => $id, 'th' => $A['a'][$id]['th'], 'link' => agUrl($A['a'][$id]), 'until' => agDay($now + AG_DAYS * 86400)];
    });
}

/* ---- signing ---- */
/** a view of Scott's link (link scanners open links too: bkBot marks those) */
function agSeen(string $id, bool $bot): void {
    agLock(function () use ($id, $bot) { $A = agAll(); if (!isset($A['a'][$id])) return;
        $v = (array) ($A['a'][$id]['views'] ?? []); $v[] = ['at' => agNow(), 'device' => dlDevice(), 'bot' => $bot ? 1 : 0]; $A['a'][$id]['views'] = array_slice($v, -40); agSave($A); });
}
/** a name that can be a signature: two letters at least */
function agNameOk(string $name): bool { return mb_strlen(trim($name)) >= 2 && preg_match('/\p{L}.*\p{L}/u', $name) === 1; }
/** the signature as posted: [png, 'typed'|'drawn'] or ['why' => ...]. Typed: the name drawn must be the name typed (ctSigMethod) */
function agSigIn(array $in, string $name) {
    if (!agNameOk($name)) return ['why' => 'Type your full name (letters) to sign.'];
    $png = ctSigOk((string) ($in['sig'] ?? '')); if ($png === null) return ['why' => (string) ($in['sigm'] ?? '') === 'typed' ? 'Your typed signature did not come through. Type your name again, or pick Draw it.' : 'Draw your signature in the box first.'];
    $how = ctSigMethod($in, $name, $png); if (is_array($how)) return $how;
    return [$png, $how];
}
/** the words the page showed must be the words kept, and the words kept must still be the words made */
function agWordsOk(array $r, string $posted): bool {
    return $posted !== '' && hash_equals((string) $r['th'], $posted) && hash_equals((string) $r['th'], agTh((string) $r['text']));
}
const AG_CHANGED = 'This agreement changed while you had it open. Reload the page, read it again, then sign.';
function agRecord(string $typed, string $title, string $how, string $sf, string $th): array {
    return ['typed' => $typed, 'title' => $title, 'at' => agNow(), 'ip' => (string) ($_SERVER['REMOTE_ADDR'] ?? ''), 'ua' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300),
        'device' => dlDevice(), 'sig' => $sf, 'method' => $how, 'th' => $th, 'words' => AG_AGREE];
}
function agPutSig(string $name, string $png): bool { $t = agDir() . '/' . $name . '.tmp'; if (file_put_contents($t, $png) === false) return false; @chmod($t, 0600); return rename($t, agDir() . '/' . $name); }
/** Scott signs, from his link */
function agSignScott(string $tok, array $in): array {
    $typed = clean($in['typed'] ?? '', 100); $title = clean($in['title'] ?? '', 100);
    if ($typed === '' || $title === '') return ['why' => 'Type your name and title.'];
    if (empty($in['agree'])) return ['why' => 'Tick “I agree to sign electronically” to sign.'];
    $s = agSigIn($in, $typed); if (isset($s['why'])) return $s; [$png, $how] = $s;
    $res = agLock(function () use ($tok, $in, $typed, $title, $png, $how) {
        $A = agAll(); $r = null; foreach ($A['a'] as $x) if (hash_equals((string) $x['tok'], $tok)) $r = $x; if (!$r) return ['why' => 'That link did not work.'];
        $st = agState($r); if ($st !== 'open') return ['why' => $st === 'expired' ? 'This link has expired.' : ($st === 'void' ? 'This link no longer works.' : 'This agreement is signed already.')];
        if (!agWordsOk($r, (string) ($in['th'] ?? ''))) return ['why' => AG_CHANGED];
        $sf = 'sig-' . $r['id'] . '-peak.png'; if (!agPutSig($sf, $png)) return ['why' => 'The signature could not be saved. Try again.'];
        $A['a'][$r['id']]['scott'] = agRecord($typed, $title, $how, $sf, (string) $r['th']);
        if (!agSave($A)) return ['why' => 'It was not saved. Try again.'];
        return ['ok' => true, 'id' => $r['id']];
    });
    if (!empty($res['ok'])) agTell('agr-scott:' . $res['id'], $typed . ' signed your Peak services agreement. It is yours to countersign: Peak home, My agreements.');
    return $res;
}
/** Matthew countersigns, from his own page (only after Scott, on the same words) */
function agSignMatthew(string $id, array $in): array {
    $typed = clean($in['typed'] ?? '', 100); $title = clean($in['title'] ?? '', 100);
    if ($typed === '') return ['why' => 'Type your name.'];
    if (empty($in['agree'])) return ['why' => 'Tick “I agree to sign electronically” to sign.'];
    $s = agSigIn($in, $typed); if (isset($s['why'])) return $s; [$png, $how] = $s;
    return agLock(function () use ($id, $in, $typed, $title, $png, $how) {
        $A = agAll(); $r = $A['a'][$id] ?? null; if (!$r) return ['why' => 'No such agreement.', 'code' => 404];
        $st = agState($r);
        if ($st === 'final') return ['why' => 'You have signed it already.', 'code' => 409];
        if ($st !== 'countersign') return ['why' => $st === 'void' ? 'That agreement was replaced.' : 'Scott has not signed it yet. You sign after him.', 'code' => 409];
        if (!agWordsOk($r, (string) ($in['th'] ?? '')) || !hash_equals((string) $r['th'], (string) ($r['scott']['th'] ?? ''))) return ['why' => AG_CHANGED, 'code' => 409];
        $sf = 'sig-' . $id . '-traverse.png'; if (!agPutSig($sf, $png)) return ['why' => 'The signature could not be saved. Try again.', 'code' => 500];
        $r['matthew'] = agRecord($typed, $title, $how, $sf, (string) $r['th']);
        $pf = 'agreement-' . $id . '.pdf'; $pdf = agPdf($r); $t = agDir() . '/' . $pf . '.tmp';
        if (file_put_contents($t, $pdf) === false) return ['why' => 'The PDF could not be saved. Try again.', 'code' => 500]; @chmod($t, 0600); rename($t, agDir() . '/' . $pf);
        $r['pdf'] = $pf; $A['a'][$id] = $r;
        if (!agSave($A)) return ['why' => 'It was not saved. Try again.', 'code' => 500];
        return ['ok' => true];
    });
}
/** Matthew hears it in his own J.A.R.V.I.S. thread (desk-auto.php acJv), once per event */
function agTell(string $key, string $text): bool {
    $go = agLock(function () use ($key) { $A = agAll(); $A['told'] = (array) ($A['told'] ?? []); if (isset($A['told'][$key])) return false; $A['told'][$key] = agNow(); agSave($A); return true; });
    if (!$go) return false;
    try { return function_exists('acJv') && acJv($text); } catch (Throwable $e) { error_log('agreement notice: ' . $e->getMessage()); return false; }
}

/* ---- the PDF: the words, both signatures and dates in Section 7's table, then the signing record on a page of its own ---- */
function agPdfLead(string $t): ?array { return preg_match('/^((?:\d+\.\d+ )?)\*\*(.+?)\*\*\s*(.*)$/u', $t, $m) ? [trim($m[1] . $m[2]), $m[3]] : null; }
function agPlain(string $t): string { return str_replace('**', '', $t); }
function agHow(array $s): string { return ($s['method'] ?? '') === 'typed' ? 'Typed: the signer typed their name and adopted it, shown in a script style, as their signature.' : (($s['method'] ?? '') === 'drawn' ? 'Drawn: the signer drew their signature on screen (finger or mouse).' : 'Signed electronically.'); }
function agPdf(array $r): string {
    $S = $r['scott'] ?? null; $M = $r['matthew'] ?? null;
    $date = $S ? 'Date signed: ' . agDay((int) $S['at']) . ($M && agDay((int) $M['at']) !== agDay((int) $S['at']) ? ' · Countersigned: ' . agDay((int) $M['at']) : '') : 'Not signed yet';
    $B = [['rule'], ['k', 'SERVICES AGREEMENT']]; $first = true;
    foreach (agBlocks((string) $r['text']) as $b) {
        if ($b[0] === 'h1') { $B[] = ['h1', agPlain($b[1])]; if ($first) { $B[] = ['b', $date]; $B[] = ['small', 'Text fingerprint (SHA-256): ' . $r['th']]; $B[] = ['gap', 4]; } $first = false; continue; }
        if ($b[0] === 'h2') { $B[] = ['h2', agPlain($b[1])]; continue; }
        if ($b[0] === 'li') { $B[] = ['p', '   ' . agPlain($b[1])]; $B[] = ['gap', 2]; continue; }
        if ($b[0] === 'p') { $x = agPdfLead($b[1]); $B[] = $x ? ['kv', $x[0], agPlain($x[1])] : ['p', agPlain($b[1])]; $B[] = ['gap', 5]; continue; }
        /* a table: each row in turn, its first cell bold, the others under the column names */
        if (!agIsSigTable($b[1], $b[2])) {
            foreach ($b[2] as $row) { $B[] = ['b', agPlain((string) $row[0])];
                foreach (array_slice($row, 1, null, true) as $ci => $c) $B[] = ['kv', agPlain((string) ($b[1][$ci] ?? '')) . ':', agPlain((string) $c)];
                $B[] = ['gap', 5]; }
            continue;
        }
        foreach (['scott' => 1, 'matthew' => 2] as $who => $ci) {
            $s = $r[$who] ?? null; $B[] = ['gap', 4]; $B[] = ['b', agPlain((string) $b[1][$ci])];
            foreach ($b[2] as $row) { $k = strtolower((string) $row[0]); $lab = agPlain((string) $row[0]) . ':';
                if ($k === 'signature') { $im = is_array($s) ? ctPngDecode((string) @file_get_contents(agDir() . '/' . basename((string) $s['sig']))) : null;
                    if ($im) { $B[] = ['small', 'Signature (' . (($s['method'] ?? '') === 'typed' ? 'typed' : 'drawn') . '):']; $B[] = ['img', $im]; } else $B[] = ['kv', $lab, 'not signed']; continue; }
                if ($k === 'date signed') { $B[] = ['kv', $lab, is_array($s) ? agDay((int) $s['at']) : 'not signed']; continue; }
                if ($k === 'signed by' && is_array($s)) { $B[] = ['kv', $lab, $s['typed'] . ($s['title'] !== '' ? ', ' . $s['title'] : '')]; continue; }
                $B[] = ['kv', $lab, agPlain((string) ($row[$ci] ?? ''))]; }
        }
    }
    /* the signing record */
    $B[] = ['page']; $B[] = ['k', 'SIGNING RECORD']; $B[] = ['h1', 'Who signed, and when'];
    $B[] = ['p', 'Both parties signed online. Each saw the whole agreement and ticked “' . AG_AGREE . '” before signing.'];
    $B[] = ['kv', 'Text fingerprint (SHA-256):', (string) $r['th']];
    $B[] = ['small', 'The fingerprint is of the exact words above. Each signature below was made on these words; a change to a single character gives a different fingerprint.'];
    $B[] = ['kv', 'Signing link made:', agWhen((int) $r['at']) . ', for ' . $r['parties']['peak']['name'] . ' (' . $r['parties']['peak']['email'] . '), working until ' . agDay((int) $r['exp']) . '.'];
    foreach (['scott' => $r['parties']['peak']['org'], 'matthew' => $r['parties']['trav']['org']] as $who => $org) {
        $s = $r[$who] ?? null; $B[] = ['h2', 'For ' . $org]; if (!is_array($s)) { $B[] = ['p', 'Not signed yet.']; continue; }
        $B[] = ['kv', 'Name and title:', $s['typed'] . ($s['title'] !== '' ? ', ' . $s['title'] : '')];
        $B[] = ['kv', 'Signed:', agWhen((int) $s['at'])];
        $B[] = ['kv', 'Signature method:', agHow($s)];
        $B[] = ['kv', 'IP address:', (string) $s['ip']];
        $B[] = ['kv', 'Device:', (string) $s['device']];
        $B[] = ['kv', 'Browser (as it reported itself):', (string) $s['ua'] !== '' ? (string) $s['ua'] : 'not given'];
        $B[] = ['kv', 'Words signed (SHA-256):', (string) $s['th']];
        $B[] = ['kv', 'Signed through:', $who === 'scott' ? 'a private signing link' : 'his own sign-in'];
    }
    $B[] = ['gap', 8]; $B[] = ['small', 'This PDF was made ' . agWhen(agNow()) . '.'];
    return ctPdf($B, (string) $r['title'] . ' · signed', 'Services agreement with Traverse Platforms · ' . substr((string) $r['th'], 0, 16));
}

/* ---- Matthew's page ---- */
function agCard(array $r): array {
    $h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); $st = agState($r);
    $who = function ($s) { if (!is_array($s)) return null; return ['typed' => $s['typed'], 'title' => $s['title'], 'at' => (int) $s['at'], 'when' => agWhen((int) $s['at']), 'ip' => $s['ip'], 'device' => $s['device'], 'method' => (string) ($s['method'] ?? ''), 'how' => agHow($s), 'sig' => agSigData($s)]; };
    $seen = 0; foreach ((array) ($r['views'] ?? []) as $v) if (empty($v['bot'])) $seen = max($seen, (int) $v['at']);
    return ['ok' => true, 'id' => $r['id'], 'title' => $r['title'], 'state' => $st, 'th' => $r['th'], 'made' => (int) $r['at'], 'until' => agDay((int) $r['exp']),
        'link' => $st === 'void' ? '' : agUrl($r), 'opened' => $seen ? agWhen($seen) : '', 'parties' => $r['parties'],
        'scott' => $who($r['scott'] ?? null), 'matthew' => $who($r['matthew'] ?? null), 'html' => agHtml($h, $r), 'pdf' => $st === 'final' && $r['pdf'] !== '',
        'copy' => is_array($r['copy'] ?? null) ? ['at' => (int) $r['copy']['at'], 'when' => agWhen((int) $r['copy']['at']), 'to' => $r['copy']['to']] : null];
}
/** the home tile: what is waiting */
function agTile(): ?array {
    $r = agLatest(); if (!$r) return null;
    return ['k' => 'agreements', 'href' => '../agreement/', 'n' => ['state' => agState($r), 'who' => $r['parties']['peak']['name']]];
}
function agAction(string $action, bool $isPost, array $body, string $real, string $me): array {
    if (!agMay($real, $me)) fail('This page is Matthew’s own.', 403);
    if ($action === 'agr') {
        if ($isPost) fail('GET only.', 405);
        $r = agLatest(); if (!$r) return ['ok' => true, 'none' => true];
        return agCard($r);
    }
    if ($action === 'agrpdf') {
        if ($isPost) fail('GET only.', 405);
        $r = agAll()['a'][(string) ($_GET['id'] ?? '')] ?? null; $f = $r && agState($r) === 'final' ? agDir() . '/' . basename((string) $r['pdf']) : '';
        if ($f === '' || !is_file($f)) fail('No signed PDF yet.', 404);
        ctStream($f, 'Peak-services-agreement-signed');
    }
    if (!$isPost) fail('POST required', 405);
    $id = (string) ($body['id'] ?? ''); if (!preg_match('/^a[0-9a-f]{10}$/', $id) || !isset(agAll()['a'][$id])) fail('No such agreement.', 404);
    if ($action === 'agrsign') {
        $x = agSignMatthew($id, $body); if (empty($x['ok'])) fail((string) $x['why'], (int) ($x['code'] ?? 400));
        return agCard(agAll()['a'][$id]) + ['done' => 'signed'];
    }
    /* agrsend: the signed copy's link to Scott, from Matthew's own Peak mailbox, only on his press */
    if (empty($body['go'])) fail('Press Send copy to Scott to send it.', 400);
    $r = agAll()['a'][$id]; if (agState($r) !== 'final') fail('Not both signed yet: nothing to send.', 409);
    $x = agSend($r, $me); if (empty($x['ok'])) fail((string) $x['why'], 502);
    return agCard(agAll()['a'][$id]) + ['done' => 'sent'];
}
/** the email: plain text, from Matthew's own connected Peak mailbox (never Peak Partnerships, which other staff read) */
function agSend(array $r, string $me): array {
    $to = (string) $r['parties']['peak']['email']; if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return ['ok' => false, 'why' => 'Section 7 has no email for Peak.'];
    if (!function_exists('tmLoad') || tmLoad() !== '' || !function_exists('pmSendOne') || !function_exists('pmFrom')) return ['ok' => false, 'why' => 'Peak email is not set up on this server.'];
    if (!pmConn()['connected']) return ['ok' => false, 'why' => 'Your Peak mailbox is not connected (Outbox, Peak section).'];
    $F = pmFrom(['sendFrom' => 'me']); if (!empty($F['shared']) || ($F['email'] ?? '') === '') return ['ok' => false, 'why' => 'Your own Peak mailbox is not the connected one, so nothing was sent.'];
    $first = explode(' ', (string) $r['parties']['peak']['name'])[0];
    $body = "Hi $first,\n\nThanks for signing. Here is our signed services agreement, with both signatures:\n" . agUrl($r) . "\n\nThe page has the signed PDF to download and keep.\n\nMatthew Sharpe\nTraverse Platforms";
    $x = pmSendOne(['to' => $to, 'subject' => 'Our signed services agreement', 'body' => $body], null, $F);
    if (empty($x['ok'])) return ['ok' => false, 'why' => 'It did not send: ' . (string) ($x['why'] ?? 'Microsoft refused it')];
    agLock(function () use ($r, $to, $me, $F) { $A = agAll(); $A['a'][$r['id']]['copy'] = ['at' => agNow(), 'to' => $to, 'by' => $me, 'from' => (string) $F['email']]; agSave($A); });
    return ['ok' => true];
}
