<?php
/* Write-offs, inside J.A.R.V.I.S. (30 Nov 2026; Matthew: "can u make the write offs open up in jarvis instead of externally"). The Spend Ledger
   was a claude.ai artifact (HkpfBRs3xfzaHUcYkymiw2) that cannot be framed here; it moved, data and all, to this store. The math is the
   artifact's own and runs in the page (writeoffs.js beside app.php, sent to his sign-in by action=jvwojs); this file only keeps the documents and the receipt files.

   Where: data/finance/writeoffs/ (folder 0700, every file 0600; never under public_html, never in git):
     expenses.json  mileage.json  taxyear.json  receipts.json   each {"docs": {id: data}}, the same fields the artifact kept
     receipts/<id>.<ext>   the photo or PDF itself (JPEG, PNG, WebP, GIF or PDF, checked by its bytes), served only through api.php
   Writes go to a temp file and are renamed over the real one under a lock (jput); a write that fails leaves the old file whole, and a file that
   cannot be read refuses writes instead of being replaced by an empty one. Tax records: kept 3 years; the folder IS in the nightly encrypted
   off-site backup (traverse/ops/cloud-server-backup.sh), unlike the rest of data/finance. Nothing here sends, posts or moves money. */
declare(strict_types=1);

const WO_COLS = ['expenses', 'mileage', 'taxyear', 'receipts'];
const WO_ENT = ['sixfold', 'a365', 'surge', 'traverse', 'unsorted'];
const WO_KIND = ['monthly', 'yearly', 'once'];
const WO_REIMB = ['none', 'owed', 'repaid'];
const WO_STATUS = ['active', 'planned', 'cancelled'];
const WO_CAT = ['', 'software', 'hosting', 'office', 'equipment', 'vehicle', 'advertising', 'labor', 'supplies', 'other'];
const WO_WORK = ['surge', 'peak', 'sixfold', 'traverse'];
const WO_MAX_FILE = 20 * 1024 * 1024;
const WO_MAX_ALL = 2048 * 1024 * 1024;
const WO_TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif', 'application/pdf' => 'pdf'];

function woDir(): string {
    $f = aDataDir() . '/finance'; if (!is_dir($f)) @mkdir($f, 0700, true);
    $d = $f . '/writeoffs'; if (!is_dir($d . '/receipts')) { @mkdir($d . '/receipts', 0700, true); @chmod($d, 0700); @chmod($d . '/receipts', 0700); }
    return $d;
}
function woName(string $col): string { woDir(); return 'finance/writeoffs/' . $col . '.json'; }
/** the documents of one collection; null when the file is there but cannot be read (then nothing may write over it) */
function woRead(string $col): ?array {
    $f = aDataDir() . '/' . woName($col);
    if (!is_file($f)) return [];
    $raw = (string) @file_get_contents($f);
    if (trim($raw) === '') return filesize($f) === 0 ? [] : null;
    $j = json_decode($raw, true);
    if (!is_array($j) || !is_array($j['docs'] ?? null)) return null;
    return $j['docs'];
}
/** read-modify-write one collection under its lock; $fn gets the docs and returns them (or a string: the error, nothing written) */
function woEdit(string $col, callable $fn): array|string {
    $lk = fopen(aDataDir() . '/' . woName($col) . '.lock', 'c');
    if (!$lk) return 'The store could not be opened.';
    flock($lk, LOCK_EX);
    try {
        $docs = woRead($col);
        if ($docs === null) return 'The ' . $col . ' file could not be read, so nothing was changed. Nothing is lost: tell the desk.';
        $out = $fn($docs);
        if (is_string($out)) return $out;
        if (!jput(woName($col), ['docs' => (object) $out])) return 'That did not save (the server could not write it). Nothing was changed.';
        return $out;
    } finally { flock($lk, LOCK_UN); fclose($lk); }
}

/* ---------------------------------------------------------------- cleaning what comes in */
function woStr($v, int $n): string {
    $s = (string) preg_replace('/[\x00-\x09\x0B-\x1F\x7F]+/u', ' ', is_scalar($v) ? (string) $v : '');
    return mb_substr(trim($s), 0, $n);
}
function woNum($v, bool $int = false, ?float $max = null): float|int|null|false {   /* null stays null; false = not a number */
    if ($v === null || $v === '') return null;
    if (!is_int($v) && !is_float($v)) return false;
    if (!is_finite((float) $v) || $v < 0 || ($max !== null && $v > $max)) return false;
    return $int ? (int) round($v) : (is_int($v) ? $v : round((float) $v, 2));
}
/** '' or a real day; 4 Dec: 2026-02-30 and 2026-13-45 used to pass (the page's date box cannot make them, a desk session's jvwo.php set could) */
function woYmd($v): ?string { $s = is_string($v) ? $v : ''; return $s === '' || (preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D', $s, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1])) ? $s : null; }
/** today in Colorado: the server's clock is UTC, so date() is already tomorrow after 5 pm (4 pm in summer) */
function woToday(string $f = 'Y-m-d'): string { return (new DateTime('now', new DateTimeZone('America/Denver')))->format($f); }
function woTs($v): string { $s = is_string($v) ? $v : ''; return preg_match('/^[0-9T:.+\-Z]{0,40}$/D', $s) ? $s : ''; }
function woIdOk(string $id): bool { return (bool) preg_match('/^[A-Za-z0-9_-]{1,64}$/D', $id); }
function woNewId(string $p): string { return $p . base_convert((string) (int) (microtime(true) * 1000), 10, 36) . bin2hex(random_bytes(3)); }

function woExpense(array $x): array|string {
    $o = [];
    if (woStr($x['item'] ?? '', 200) === '') return 'Say what the expense is.';
    foreach (['item' => 200, 'vendor' => 160, 'paidBy' => 120, 'notes' => 4000, 'receipt' => 400, 'taxNote' => 2000, 'reimbBy' => 120, 'reimbNote' => 400] as $k => $n)
        if (array_key_exists($k, $x)) $o[$k] = woStr($x[$k], $n);
    foreach (['entity' => WO_ENT, 'kind' => WO_KIND, 'reimb' => WO_REIMB, 'status' => WO_STATUS, 'category' => WO_CAT] as $k => $ok)
        if (array_key_exists($k, $x)) { if (!in_array($x[$k], $ok, true)) return 'That ' . $k . ' is not one of the choices.'; $o[$k] = $x[$k]; }
    foreach (['date', 'next'] as $k) if (array_key_exists($k, $x)) { $d = woYmd($x[$k]); if ($d === null) return 'Dates are like 2026-11-30.'; $o[$k] = $d; }
    foreach (['createdAt', 'updatedAt'] as $k) if (array_key_exists($k, $x)) $o[$k] = woTs($x[$k]);
    if (array_key_exists('amount', $x)) { $a = woNum($x['amount']); if ($a === false) return 'The amount has to be a number, like 12.99.'; $o['amount'] = $a; }
    if (array_key_exists('bizPct', $x)) { $p = woNum($x['bizPct'], false, 100); if ($p === false) return 'Business use is a percent from 0 to 100.'; $o['bizPct'] = $p ?? 100; }
    if (array_key_exists('whoPaidCheck', $x)) $o['whoPaidCheck'] = (bool) $x['whoPaidCheck'];
    if (array_key_exists('tax', $x)) {
        if (!is_array($x['tax'])) return 'The tax figures did not come through.';
        $t = [];
        foreach ($x['tax'] as $y => $v) {
            if (!preg_match('/^\d{4}$/D', (string) $y) || !is_array($v)) return 'The tax figures did not come through.';
            $ty = [];
            foreach (['n' => true, 'total' => false, 'reimb' => false] as $k => $int) if (array_key_exists($k, $v)) { $n = woNum($v[$k], $int); if ($n === false) return 'Charges, total paid and reimbursed have to be numbers.'; if ($n !== null) $ty[$k] = $n; }
            $t[(string) $y] = (object) $ty;
        }
        $o['tax'] = (object) $t;
    }
    return $o;
}
function woTrip(array $x): array|string {
    $d = woYmd($x['date'] ?? ''); if (!$d) return 'Give the trip a date.';
    $w = woStr($x['where'] ?? '', 300); if ($w === '') return 'Say where you went or why.';
    $m = woNum($x['miles'] ?? null); if (!$m || $m <= 0) return 'Miles has to be a number above 0, like 12.4.';
    $wk = $x['work'] ?? 'traverse'; if (!in_array($wk, WO_WORK, true)) return 'That work is not one of the choices.';
    $o = ['date' => $d, 'where' => $w, 'miles' => is_float($m) ? round($m, 1) : $m, 'work' => $wk, 'roundTrip' => !empty($x['roundTrip'])];
    foreach (['createdAt', 'updatedAt'] as $k) if (array_key_exists($k, $x)) $o[$k] = woTs($x[$k]);
    return $o;
}
function woYear(array $x): array|string {
    $o = [];
    $nums = function (array $src, array $keys, &$err) { $r = []; foreach ($keys as $k) if (array_key_exists($k, $src)) { $n = woNum($src[$k]); if ($n === false) { $err = $k; return $r; } $r[$k] = $n; } return $r; };
    if (array_key_exists('income', $x)) {
        $i = $x['income']; if (!is_array($i)) return 'The income figures did not come through.';
        $err = null; $inc = $nums($i, ['other', 'fedEst', 'coEst', 'priorFed', 'priorAgi', 'priorCo'], $err); if ($err) return 'Income figures have to be numbers (' . $err . ').';
        foreach (['otherNote' => 200] as $k => $n) if (array_key_exists($k, $i)) $inc[$k] = woStr($i[$k], $n);
        if (array_key_exists('w2', $i)) { $w = is_array($i['w2']) ? $i['w2'] : []; $w2 = $nums($w, ['wages', 'fedWh', 'coWh', 'ss', 'med', 'pfml'], $err); if ($err) return 'W-2 figures have to be numbers (' . $err . ').'; if (array_key_exists('employer', $w)) $w2['employer'] = woStr($w['employer'], 160); $inc['w2'] = (object) $w2; }
        if (array_key_exists('payers', $i)) {
            $ps = [];
            foreach (array_slice(is_array($i['payers']) ? array_values($i['payers']) : [], 0, 30) as $p) {
                if (!is_array($p)) continue; $q = $nums($p, ['paid', 'expected', 'left'], $err); if ($err) return '1099 figures have to be numbers (' . $err . ').';
                foreach (['name' => 120, 'note' => 600] as $k => $n) if (array_key_exists($k, $p)) $q[$k] = woStr($p[$k], $n);
                $ps[] = (object) $q;
            }
            $inc['payers'] = $ps;
        }
        if (array_key_exists('next', $i)) { $nx = is_array($i['next']) ? $i['next'] : []; $n2 = $nums($nx, ['income', 'exp', 'fedWh', 'coWh'], $err); if ($err) return 'Next year\'s figures have to be numbers (' . $err . ').'; if (array_key_exists('note', $nx)) $n2['note'] = woStr($nx['note'], 300); $inc['next'] = (object) $n2; }
        $o['income'] = (object) $inc;
    }
    foreach (['odoStart' => true, 'odoEnd' => true, 'truckReimb' => false] as $k => $int) if (array_key_exists($k, $x)) { $n = woNum($x[$k], $int); if ($n === false) return 'Odometer readings and the truck reimbursement are numbers.'; $o[$k] = $n; }
    if (is_int($o['odoStart'] ?? null) && is_int($o['odoEnd'] ?? null) && $o['odoEnd'] <= $o['odoStart']) return 'The end-of-year reading has to be higher than the start.';
    foreach (['truckBy' => 80, 'truckNote' => 300] as $k => $n) if (array_key_exists($k, $x)) $o[$k] = woStr($x[$k], $n);
    if (array_key_exists('updatedAt', $x)) $o['updatedAt'] = woTs($x['updatedAt']);
    return $o;
}
function woLink($l): array|null|string {
    if ($l === null || $l === '' || $l === false) return null;
    if (!is_array($l) || !in_array($l['type'] ?? '', ['expense', 'trip', 'odo'], true) || !woIdOk((string) ($l['id'] ?? ''))) return 'That match did not come through.';
    if ($l['type'] === 'odo' && !preg_match('/^(start|end)-\d{4}$/D', (string) $l['id'])) return 'That match did not come through.';
    return ['type' => $l['type'], 'id' => (string) $l['id']];
}

/* ---------------------------------------------------------------- reads */
function woList(array $docs): array { $o = []; foreach ($docs as $id => $d) $o[] = ['id' => (string) $id] + (is_array($d) ? $d : []); return $o; }
function woUsage(?array $rc = null): array {
    $rc ??= woRead('receipts') ?? []; $b = 0; foreach ($rc as $r) $b += (int) ($r['size'] ?? 0);
    return ['bytes' => $b, 'files' => count($rc), 'maxBytes' => WO_MAX_ALL];
}
function woAll(): array {
    $o = ['ok' => true];
    foreach (WO_COLS as $c) { $d = woRead($c); if ($d === null) return ['ok' => false, 'error' => 'The ' . $c . ' file could not be read. Nothing is lost: tell the desk.']; $o[$c] = $c === 'taxyear' ? (object) $d : woList($d); if ($c === 'receipts') $o['usage'] = woUsage($d); }
    foreach ($o['receipts'] as &$r) unset($r['file']);
    unset($r);
    return $o;
}
/** the Money panel's Spend Ledger line, worked out here now (it was pushed from the laptop's copy of the artifact; jarvis-money.mjs ledger) */
function woLedgerSummary(): ?array {
    $docs = woRead('expenses'); if (!$docs) return null;
    $out = ['monthly' => 0.0, 'yearly' => 0.0, 'once' => 0.0, 'planned' => 0.0, 'items' => 0, 'byEntity' => [], 'asOf' => woToday()];
    foreach ($docs as $d) {
        $amt = is_int($d['amount'] ?? null) || is_float($d['amount'] ?? null) ? (float) $d['amount'] : null; if ($amt === null) continue;
        if (($d['status'] ?? '') === 'cancelled') continue;
        $k = $d['kind'] ?? ''; $pm = $k === 'monthly' ? $amt : ($k === 'yearly' ? $amt / 12 : 0);
        if (($d['status'] ?? '') === 'planned') { $out['planned'] += $pm; continue; }
        $out['items']++;
        if ($k === 'monthly') $out['monthly'] += $amt; elseif ($k === 'yearly') $out['yearly'] += $amt; elseif ($k === 'once') $out['once'] += $amt;
        $e = in_array($d['entity'] ?? '', ['surge', 'sixfold', 'a365', 'traverse'], true) ? $d['entity'] : 'unsorted';
        if ($pm) $out['byEntity'][$e] = ($out['byEntity'][$e] ?? 0) + $pm;
    }
    $out['perMonth'] = round($out['monthly'] + $out['yearly'] / 12, 2);
    foreach (['monthly', 'yearly', 'once', 'planned'] as $k) $out[$k] = round($out[$k], 2);
    foreach ($out['byEntity'] as $k => $v) $out['byEntity'][$k] = round($v, 2);
    return $out;
}

/* ---------------------------------------------------------------- writes */
function woSet(string $col, string $id, $data): array {
    if (!in_array($col, ['expenses', 'mileage', 'taxyear'], true)) return ['ok' => false, 'error' => 'No such list.'];
    if (!is_array($data)) return ['ok' => false, 'error' => 'Nothing came through.'];
    if ($col === 'taxyear') { if (!preg_match('/^\d{4}$/D', $id)) return ['ok' => false, 'error' => 'That tax year is not right.']; }
    elseif ($id === '') $id = woNewId($col === 'expenses' ? 'e' : 't');
    elseif (!woIdOk($id)) return ['ok' => false, 'error' => 'That id is not right.'];
    $clean = $col === 'expenses' ? woExpense($data) : ($col === 'mileage' ? woTrip($data) : woYear($data));
    if (is_string($clean)) return ['ok' => false, 'error' => $clean];
    $r = woEdit($col, function ($docs) use ($id, $clean) { if (count($docs) >= 5000 && !isset($docs[$id])) return 'The list is full.'; $docs[$id] = $clean; return $docs; });
    if (is_string($r)) return ['ok' => false, 'error' => $r];
    alog('writeoffs set', ['col' => $col, 'id' => $id]);
    return ['ok' => true, 'id' => $id, 'doc' => ['id' => $id] + $clean];
}
function woDel(string $col, string $id): array {
    if (!in_array($col, WO_COLS, true) || !woIdOk($id)) return ['ok' => false, 'error' => 'That is not there any more.'];
    $file = '';
    $r = woEdit($col, function ($docs) use ($id, &$file) { if (!isset($docs[$id])) return $docs; $file = (string) ($docs[$id]['file'] ?? ''); unset($docs[$id]); return $docs; });
    if (is_string($r)) return ['ok' => false, 'error' => $r];
    if ($col === 'receipts' && preg_match('/^[A-Za-z0-9_-]{1,64}\.(jpg|png|webp|gif|pdf)$/D', $file)) @unlink(woDir() . '/receipts/' . $file);
    alog('writeoffs delete', ['col' => $col, 'id' => $id]);
    return ['ok' => true];
}
function woRelink(string $id, $link, $note = null): array {
    $l = woLink($link); if (is_string($l)) return ['ok' => false, 'error' => $l];
    if (!woIdOk($id)) return ['ok' => false, 'error' => 'That receipt is not there any more.'];
    $r = woEdit('receipts', function ($docs) use ($id, $l, $note) { if (!isset($docs[$id])) return 'That receipt is not there any more.'; $docs[$id]['link'] = $l; if ($note !== null) $docs[$id]['note'] = woStr($note, 300); return $docs; });
    return is_string($r) ? ['ok' => false, 'error' => $r] : ['ok' => true];
}
/** what a file really is, from its bytes (the name and the browser's word are not trusted) */
function woSniff(string $bin): ?string {
    if (strncmp($bin, '%PDF', 4) === 0) return 'application/pdf';
    $gi = @getimagesizefromstring($bin);
    $t = $gi ? ([IMAGETYPE_JPEG => 'image/jpeg', IMAGETYPE_PNG => 'image/png', IMAGETYPE_WEBP => 'image/webp', IMAGETYPE_GIF => 'image/gif'][$gi[2]] ?? null) : null;
    return $t;
}
function woUpload(string $bin, string $name, $link, $year, string $id = '', string $at = ''): array {
    if ($bin === '') return ['ok' => false, 'code' => 'empty', 'error' => 'That receipt did not upload. Check your connection and try again.'];
    if (strlen($bin) > WO_MAX_FILE) return ['ok' => false, 'code' => 'too_large', 'error' => 'That file is over 20 MB. Take a smaller photo or compress the PDF.'];
    $type = woSniff($bin); if (!$type) return ['ok' => false, 'code' => 'unsupported_type', 'error' => 'That file type cannot be stored. Use a photo (JPEG or PNG) or a PDF.'];
    $l = woLink($link); if (is_string($l)) return ['ok' => false, 'error' => $l];
    if ($id === '') $id = woNewId('r'); elseif (!woIdOk($id)) return ['ok' => false, 'error' => 'That id is not right.'];
    $u = woUsage(); if ($u['bytes'] + strlen($bin) > WO_MAX_ALL) return ['ok' => false, 'code' => 'quota_or_state', 'error' => 'Receipt storage is full. Delete receipts you no longer need.'];
    $file = $id . '.' . WO_TYPES[$type]; $p = woDir() . '/receipts/' . $file; $t = $p . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (@file_put_contents($t, $bin, LOCK_EX) !== strlen($bin)) { @unlink($t); return ['ok' => false, 'error' => 'That receipt did not save on the server. Try again.']; }
    @chmod($t, 0600); if (!@rename($t, $p)) { @unlink($t); return ['ok' => false, 'error' => 'That receipt did not save on the server. Try again.']; }
    $nm = woStr($name, 120); if ($nm === '') $nm = 'receipt.' . WO_TYPES[$type];
    $y = is_int($year) && $year >= 2000 && $year <= 2100 ? $year : (int) woToday('Y');
    $doc = ['file' => $file, 'name' => $nm, 'type' => $type, 'size' => strlen($bin), 'uploadedAt' => $at !== '' ? woTs($at) : gmdate('Y-m-d\TH:i:s\Z'), 'year' => $y, 'link' => $l, 'note' => ''];
    $r = woEdit('receipts', function ($docs) use ($id, $doc) { $docs[$id] = $doc; return $docs; });
    if (is_string($r)) { @unlink($p); return ['ok' => false, 'error' => $r]; }
    alog('writeoffs receipt', ['id' => $id, 'type' => $type, 'kb' => (int) round(strlen($bin) / 1024)]);
    unset($doc['file']);
    return ['ok' => true, 'id' => $id, 'doc' => ['id' => $id] + $doc];
}
/** one receipt file, to his signed-in page only (api.php checks the sign-in before this runs) */
function woServe(string $id, bool $dl): never {
    $d = woIdOk($id) ? ((woRead('receipts') ?? [])[$id] ?? null) : null;
    $f = is_array($d) ? (string) ($d['file'] ?? '') : '';
    $p = woDir() . '/receipts/' . $f;
    if (!preg_match('/^[A-Za-z0-9_-]{1,64}\.(jpg|png|webp|gif|pdf)$/D', $f) || !is_file($p)) { http_response_code(404); header('Content-Type: text/plain'); echo 'Not found'; exit; }
    $type = array_search(pathinfo($f, PATHINFO_EXTENSION), WO_TYPES, true) ?: 'application/octet-stream';
    $nm = (string) preg_replace('/[^A-Za-z0-9._ -]+/', '_', (string) ($d['name'] ?? $f)) ?: $f;
    header('Content-Type: ' . $type); header('Content-Length: ' . filesize($p));
    header('Content-Disposition: ' . ($dl ? 'attachment' : 'inline') . '; filename="' . $nm . '"');
    header('Cache-Control: private, no-store'); header('X-Content-Type-Options: nosniff');
    if ($type !== 'application/pdf') header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    readfile($p); exit;
}

/* ---------------------------------------------------------------- the page's door (api.php, after the sign-in check) */
function woHttp(string $action, array $body, bool $isPost): never {
    if ($action === 'jvwo') { session_write_close(); out(woAll()); }
    /* the sheet's own code (writeoffs.js, beside app.php): only to his sign-in, never a plain file under public_html */
    if ($action === 'jvwojs') { session_write_close(); $f = dirname(__DIR__) . '/writeoffs.js'; header('Content-Type: application/javascript; charset=utf-8'); header('Cache-Control: private, no-store'); header('X-Content-Type-Options: nosniff'); readfile($f); exit; }
    if ($action === 'jvwofile') { session_write_close(); woServe((string) ($_GET['id'] ?? ''), !empty($_GET['dl'])); }
    if (!$isPost) out(['ok' => false, 'error' => 'POST needed.'], 405);
    session_write_close();
    if ($action === 'jvwoset') out(woSet((string) ($body['col'] ?? ''), (string) ($body['id'] ?? ''), $body['data'] ?? null));
    if ($action === 'jvwodel') out(woDel((string) ($body['col'] ?? ''), (string) ($body['id'] ?? '')));
    if ($action === 'jvwolink') out(woRelink((string) ($body['id'] ?? ''), $body['link'] ?? null, $body['note'] ?? null));
    if ($action === 'jvwoup') {
        @set_time_limit(120);
        $bin = base64_decode((string) ($body['data'] ?? ''), true);
        out($bin === false ? ['ok' => false, 'error' => 'That receipt did not upload. Check your connection and try again.'] : woUpload($bin, (string) ($body['name'] ?? ''), $body['link'] ?? null, is_int($body['year'] ?? null) ? $body['year'] : null));
    }
    out(['ok' => false, 'error' => 'No such action.'], 404);
}

/* ---------------------------------------------------------------- moving in (jvwo.php import): the artifact's documents, once */
function woImport(array $in, bool $replace): array {
    $n = ['expenses' => 0, 'mileage' => 0, 'taxyear' => 0, 'receipts' => 0]; $bad = [];
    foreach (['expenses', 'mileage', 'taxyear', 'receipts'] as $c) { $d = woRead($c); if ($d === null) return ['ok' => false, 'error' => $c . ' unreadable']; if ($d && !$replace) return ['ok' => false, 'error' => $c . ' already has ' . count($d) . ' documents (use --replace)']; }
    foreach (['expenses' => 'woExpense', 'mileage' => 'woTrip', 'taxyear' => 'woYear'] as $c => $fn) {
        $docs = [];
        foreach ((array) ($in[$c] ?? []) as $x) {
            $id = (string) ($x['id'] ?? ''); $data = $x['data'] ?? null;
            if (!($c === 'taxyear' ? preg_match('/^\d{4}$/D', $id) : woIdOk($id)) || !is_array($data)) { $bad[] = $c . ':' . $id; continue; }
            $cl = $fn($data); if (is_string($cl)) { $bad[] = $c . ':' . $id . ' (' . $cl . ')'; continue; }
            $docs[$id] = $cl; $n[$c]++;
        }
        $r = woEdit($c, fn() => $docs); if (is_string($r)) return ['ok' => false, 'error' => $r];
    }
    if ($replace) { $r = woEdit('receipts', fn() => []); if (is_string($r)) return ['ok' => false, 'error' => $r]; }
    foreach ((array) ($in['receipts'] ?? []) as $x) {
        $d = is_array($x['data'] ?? null) ? $x['data'] : []; $bin = base64_decode((string) ($x['file'] ?? ''), true);
        $u = woUpload($bin === false ? '' : $bin, (string) ($d['name'] ?? ''), $d['link'] ?? null, is_int($d['year'] ?? null) ? $d['year'] : null, (string) ($x['id'] ?? ''), (string) ($d['uploadedAt'] ?? ''));
        if ($u['ok']) $n['receipts']++; else $bad[] = 'receipts:' . ($x['id'] ?? '') . ' (' . ($u['error'] ?? '') . ')';
    }
    alog('writeoffs import', $n + ['bad' => count($bad)]);
    return ['ok' => !$bad, 'counts' => $n, 'bad' => $bad];
}
/** counts and plain sums for checking a move; no names, no notes */
function woReport(): array {
    $o = ['ok' => true];
    foreach (WO_COLS as $c) { $d = woRead($c); $o[$c] = $d === null ? 'unreadable' : count($d); }
    $e = woRead('expenses') ?? []; $s = 0.0; foreach ($e as $x) $s += is_numeric($x['amount'] ?? null) ? (float) $x['amount'] : 0; $o['amountSum'] = round($s, 2);
    $m = woRead('mileage') ?? []; $mi = 0.0; foreach ($m as $x) $mi += (float) ($x['miles'] ?? 0) * (!empty($x['roundTrip']) ? 2 : 1); $o['miles'] = round($mi, 1);
    $o['usage'] = woUsage();
    $files = glob(woDir() . '/receipts/*') ?: []; $o['filesOnDisk'] = count(array_filter($files, 'is_file'));
    return $o;
}
