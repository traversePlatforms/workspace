<?php
/* Hiring desk: resume batches (9 Dec 2026; Cai Silva asked for a way to take in a pile of resumes at once). SPEC: "Resume batches".
 * Required by lib.php; never opened on its own (404). Our own design and words; nothing from any other product.
 *
 *   A batch: a name, notes (copied onto every resume's notes, editable per resume later), a job board (the location's sources, or None)
 *   and a job. Up to 100 files a batch: PDF, DOC, DOCX, TXT, RTF or PNG, 5 MB each, kept under the data folder (never served).
 *   The read: after the upload a background job (after the answer has gone, where the server allows it; else each look at the batches)
 *   takes the text out of each file and fills first name, last name, email and phone by plain rules (resume.php, resumeFields). No AI.
 *   PNG files have no text to read here (no OCR on the server), so they wait in the queue with empty fields.
 *   The queue: one resume at a time; Save to the call list goes through the desk's own intake (intakeSave: the duplicate check, then
 *   Merge, Keep both or Skip), lands the person as Processed with the notes, stars and the file, and, when ticked, writes the "First
 *   outreach" template to the outbox (held: nothing is sent). Remove keeps the resume with a reason; Restore brings it back.
 *
 * Item status: open (in the queue), saved, removed. Read status: wait, reading, done (text found), none (no text: PNG or a scan). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const RQ_EXT = ['pdf' => 'application/pdf', 'doc' => 'application/msword', 'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'txt' => 'text/plain', 'rtf' => 'application/rtf', 'png' => 'image/png'];
const RQ_MAX_FILE = 5 * 1024 * 1024;
const RQ_MAX_BATCH = 100;
const RQ_NONE = 'None';

/* a batch file: one of the six types, 5 MB at most, and its first bytes say so */
function rqFileCheck(string $name, string $tmp, int $size): string {
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    if (!isset(RQ_EXT[$ext])) return 'Only PDF, DOC, DOCX, TXT, RTF or PNG files.';
    if ($size <= 0 || $size > RQ_MAX_FILE) return 'Files up to 5 MB.';
    $h = (string) @file_get_contents($tmp, false, null, 0, 512);
    $ok = match ($ext) { 'pdf' => str_starts_with($h, '%PDF'), 'doc' => str_starts_with($h, "\xD0\xCF\x11\xE0"), 'docx' => str_starts_with($h, "PK\x03\x04"),
        'rtf' => str_starts_with(ltrim($h, "\xEF\xBB\xBF \r\n\t"), '{\rtf'), 'png' => str_starts_with($h, "\x89PNG\r\n\x1A\n"), 'txt' => $h !== '' && !str_contains($h, "\0") };
    return $ok ? '' : 'That file is not a real ' . strtoupper($ext) . '.';
}
function rqSourceOk(array $loc, string $src): string {
    $src = oneLine($src, 60); if ($src === '' || $src === RQ_NONE) return RQ_NONE;
    if (!in_array($src, (array) locSettings($loc)['sources'], true)) fail('Pick a job board from the list.');
    return $src;
}
function rqBatch(int $id): array { $b = one('SELECT * FROM rbatches WHERE id = ?', [$id]); if (!$b) fail('No such batch.', 404); return $b; }
function rqItem(int $id): array { $r = one('SELECT * FROM rqueue WHERE id = ?', [$id]); if (!$r) fail('No such resume.', 404); return $r; }

function rqBatchCreate(int $locId, array $b, string $by): int {
    $l = loc($locId); $name = oneLine($b['name'] ?? '', 80);
    if ($name === '') $name = 'Batch of ' . (new DateTimeImmutable('now', tzOf($l)))->format('M j, g:i a');
    $src = rqSourceOk($l, (string) ($b['source'] ?? '')); $job = oneLine($b['job'] ?? '', 80); $notes = clean($b['notes'] ?? '', 2000);
    return tx(function () use ($locId, $name, $src, $job, $notes, $by) {
        q('INSERT INTO rbatches (loc_id, name, notes, source, job, by, at) VALUES (?,?,?,?,?,?,?)', [$locId, $name, $notes, $src, $job, $by, time()]);
        $id = (int) db()->lastInsertId();
        logLine('audit.log', ['at' => time(), 'by' => $by, 'kind' => 'resume batch', 'loc' => $locId, 'batch' => $id]);
        return $id;
    });
}
/* one uploaded file into a batch: stored (0600, a random name, under files/<location>/), its queue row waiting to be read */
function rqAddFile(array $batch, string $name, string $tmp, string $by): int {
    return tx(function () use ($batch, $name, $tmp, $by) {
        if ((int) val('SELECT COUNT(*) FROM rqueue WHERE batch_id = ?', [$batch['id']]) >= RQ_MAX_BATCH) fail('A batch holds up to ' . RQ_MAX_BATCH . ' files.');
        $lid = (int) $batch['loc_id']; $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        $dir = dataDir() . '/files/' . $lid; ensureDir(dataDir() . '/files'); ensureDir($dir);
        $stored = bin2hex(random_bytes(8)) . '.' . $ext;
        if (!@copy($tmp, $dir . '/' . $stored)) fail('The file could not be saved.', 500);
        @chmod($dir . '/' . $stored, 0600); $now = time();
        q('INSERT INTO files (app_id, loc_id, name, stored, mime, size, text, at) VALUES (?,?,?,?,?,?,?,?)', [null, $lid, mb_substr(basename($name), 0, 120), $stored, RQ_EXT[$ext], (int) filesize($dir . '/' . $stored), '', $now]);
        $fid = (int) db()->lastInsertId();
        q('INSERT INTO rqueue (batch_id, loc_id, file_id, status, readst, source, job, notes, by, at, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
            [$batch['id'], $lid, $fid, 'open', $ext === 'png' ? 'none' : 'wait', $batch['source'], $batch['job'], $batch['notes'], $by, $now, $now]);
        $rid = (int) db()->lastInsertId();
        /* with the call-list sequence on, the ticks start as its first step has them (Cai: email and text) */
        if ($c = cadence(loc($lid))) q('UPDATE rqueue SET send_email = ?, send_text = ? WHERE id = ?', [($c['steps'][0]['email'] ?? '') !== '' ? 1 : 0, tplTextOn($lid, (string) ($c['steps'][0]['text'] ?? '')) ? 1 : 0, $rid]);
        return $rid;
    });
}

/* the read: claim one waiting resume (a claim older than 2 minutes is taken over), read it outside the write lock, then fill the fields
   that are still empty (a field typed in meanwhile is kept) */
function rqReadOne(int $id): bool {
    $now = time();
    $got = tx(fn() => q("UPDATE rqueue SET readst = 'reading', claim = ? WHERE id = ? AND (readst = 'wait' OR (readst = 'reading' AND claim < ?))", [$now, $id, $now - 120])->rowCount());
    if (!$got) return false;
    $it = one('SELECT r.*, f.stored, f.name AS fname FROM rqueue r JOIN files f ON f.id = r.file_id WHERE r.id = ?', [$id]); if (!$it) return false;
    $path = dataDir() . '/files/' . (int) $it['loc_id'] . '/' . basename((string) $it['stored']); $ext = strtolower(pathinfo((string) $it['stored'], PATHINFO_EXTENSION));
    try { $text = is_file($path) ? resumeText($path, $ext) : ''; } catch (Throwable) { $text = ''; }
    $g = resumeFields($text, (string) $it['fname']);
    tx(function () use ($id, $it, $text, $g) {
        q('UPDATE files SET text = ? WHERE id = ?', [$text, $it['file_id']]);
        $cur = rqItem($id); $set = ['readst' => $text !== '' ? 'done' : 'none', 'read_at' => time(), 'claim' => null, 'updated' => time()];
        foreach (['first', 'last', 'email', 'phone', 'city', 'zip'] as $k) if ((string) $cur[$k] === '' && (string) $g[$k] !== '') $set[$k] = $g[$k];
        $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))); q("UPDATE rqueue SET $cols WHERE id = ?", [...array_values($set), $id]);
    });
    return true;
}
/* read what is waiting, for up to $secs seconds (the background job after an upload, each look at the batches, `php hire.php readq`) */
function rqReadPending(float $secs, ?int $locId = null): int {
    $t0 = microtime(true); $n = 0; $tried = [];
    while (microtime(true) - $t0 < $secs) {
        $r = one("SELECT id FROM rqueue WHERE (readst = 'wait' OR (readst = 'reading' AND claim < ?))" . ($locId ? ' AND loc_id = ' . (int) $locId : '') . ($tried ? ' AND id NOT IN (' . implode(',', $tried) . ')' : '') . ' ORDER BY id LIMIT 1', [time() - 120]);
        if (!$r) break; $tried[] = (int) $r['id'];
        if (rqReadOne((int) $r['id'])) $n++;
    }
    return $n;
}

/* the batches of a location with their counts: files, still to read, read and waiting in the queue, saved, removed */
function rqBatches(int $locId): array {
    return array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'notes' => $r['notes'], 'source' => $r['source'], 'job' => $r['job'], 'by' => $r['by'], 'at' => (int) $r['at'],
        'files' => (int) $r['files'], 'queued' => (int) $r['queued'], 'read' => (int) $r['ready'], 'saved' => (int) $r['saved'], 'removed' => (int) $r['removed']],
        all("SELECT b.*, COUNT(r.id) AS files, COALESCE(SUM(r.status = 'open' AND r.readst IN ('wait','reading')), 0) AS queued, COALESCE(SUM(r.status = 'open' AND r.readst IN ('done','none')), 0) AS ready,
            COALESCE(SUM(r.status = 'saved'), 0) AS saved, COALESCE(SUM(r.status = 'removed'), 0) AS removed FROM rbatches b LEFT JOIN rqueue r ON r.batch_id = b.id WHERE b.loc_id = ? GROUP BY b.id ORDER BY b.id DESC", [$locId]));
}
function rqOut(array $r, bool $full = false): array {
    $f = one('SELECT id, name, mime, size, text FROM files WHERE id = ?', [$r['file_id']]) ?? ['id' => 0, 'name' => '', 'mime' => '', 'size' => 0, 'text' => ''];
    $o = ['id' => (int) $r['id'], 'batch_id' => (int) $r['batch_id'], 'batch' => (string) (val('SELECT name FROM rbatches WHERE id = ?', [$r['batch_id']]) ?? ''), 'loc_id' => (int) $r['loc_id'],
        'status' => $r['status'], 'readst' => $r['readst'], 'first' => $r['first'], 'last' => $r['last'], 'email' => $r['email'], 'phone' => $r['phone'], 'phoneShow' => showPhone($r['phone']),
        'source' => $r['source'], 'job' => $r['job'], 'rating' => $r['rating'] === null ? null : (int) $r['rating'], 'notes' => $r['notes'], 'send_email' => (int) $r['send_email'], 'send_text' => (int) $r['send_text'],
        'removed_reason' => $r['removed_reason'], 'removed_note' => $r['removed_note'], 'removed_by' => $r['removed_by'], 'removed_at' => $r['removed_at'] === null ? null : (int) $r['removed_at'],
        'app_id' => $r['app_id'] === null ? null : (int) $r['app_id'], 'saved_by' => $r['saved_by'], 'at' => (int) $r['at'],
        'file' => ['id' => (int) $f['id'], 'name' => $f['name'], 'mime' => $f['mime'], 'size' => (int) $f['size'], 'ext' => strtolower(pathinfo((string) $f['name'], PATHINFO_EXTENSION))]];
    if ($full) {
        $o['text'] = mb_substr((string) $f['text'], 0, 20000);
        $o['dups'] = $r['status'] === 'open' ? dupFind((int) $r['loc_id'], rqFields($r)) : [];
    }
    return $o;
}
/* the queue as the desk's applicant fields */
function rqFields(array $r): array {
    $src = (string) $r['source']; $bn = (string) (val('SELECT name FROM rbatches WHERE id = ?', [$r['batch_id']]) ?? '');
    return ['name' => trim($r['first'] . ' ' . $r['last']), 'phone' => (string) $r['phone'], 'email' => (string) $r['email'], 'job' => (string) $r['job'],
        'source' => $src === '' || $src === RQ_NONE ? 'Other' : $src, 'source_detail' => oneLine('Resume batch: ' . $bn, 120), 'city' => (string) $r['city'], 'zip' => (string) $r['zip'], 'rawPhone' => ''];
}
/* edits to a resume in the queue (kept as typed, so previous / next never loses them) */
function rqEdit(array $r, array $in, string $by): array {
    if ($r['status'] !== 'open') fail('That resume is not in the queue.');
    $l = loc((int) $r['loc_id']); $set = [];
    foreach (['first', 'last'] as $k) if (array_key_exists($k, $in)) $set[$k] = oneLine($in[$k], 60);
    if (array_key_exists('email', $in)) { $e = trim((string) $in['email']); $n = normEmail($e); if ($e !== '' && $n === '') fail('That email does not look right.'); $set['email'] = $n; }
    if (array_key_exists('phone', $in)) { $p = trim((string) $in['phone']); $n = normPhone($p); if ($p !== '' && $n === '') fail('That phone number does not look right.'); $set['phone'] = $n; }
    if (array_key_exists('source', $in)) $set['source'] = rqSourceOk($l, (string) $in['source']);
    if (array_key_exists('job', $in)) $set['job'] = oneLine($in['job'], 80);
    if (array_key_exists('rating', $in)) { $v = (int) $in['rating']; $set['rating'] = $v >= 1 && $v <= 5 ? $v : null; }
    if (array_key_exists('notes', $in)) $set['notes'] = clean($in['notes'], 4000);
    foreach (['send_email', 'send_text'] as $k) if (array_key_exists($k, $in)) $set[$k] = !empty($in[$k]) ? 1 : 0;
    if (!$set) return $r;
    $set['updated'] = time();
    $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))); q("UPDATE rqueue SET $cols WHERE id = ?", [...array_values($set), $r['id']]);
    return rqItem((int) $r['id']);
}
function rqRemoveSet(array $r, string $reason, string $note, string $by): void {
    q("UPDATE rqueue SET status = 'removed', removed_reason = ?, removed_note = ?, removed_by = ?, removed_at = ?, updated = ? WHERE id = ?", [$reason, $note, $by, time(), time(), $r['id']]);
    logLine('audit.log', ['at' => time(), 'by' => $by, 'kind' => 'resume removed', 'loc' => (int) $r['loc_id'], 'resume' => (int) $r['id'], 'reason' => $reason]);
}
/* Save to the call list: the desk's intake with its duplicate check. $choice '' asks (returns the matches); merge | keep | skip. */
function rqSave(array $r, string $choice, int $mergeInto, string $by): array {
    if ($r['status'] !== 'open') fail('That resume is not in the queue.');
    $f = rqFields($r); $now = time();
    if ($f['name'] === '' && $f['phone'] === '' && $f['email'] === '') fail('A name, phone or email is needed.');
    $res = intakeSave((int) $r['loc_id'], $f, $by, 'resume batch', $choice, $mergeInto);
    if (!$res['saved']) {
        if (!empty($res['skipped'])) { rqRemoveSet($r, 'Duplicate', 'Skipped: matches #' . implode(', #', array_column($res['dup'], 'id')), $by); return ['saved' => false, 'skipped' => true]; }
        return $res;
    }
    $a = app((int) $res['id']); $file = one('SELECT * FROM files WHERE id = ?', [$r['file_id']]);
    q('UPDATE files SET app_id = ? WHERE id = ?', [$a['id'], $r['file_id']]);
    $read = resumeRead((string) ($file['text'] ?? ''), loc((int) $r['loc_id']), $a); $x = extra($a); $x['read'] = $read;
    $queued = 0;
    if (!empty($res['merged'])) {
        /* into someone already here: the file and the notes go onto their record; their status and stars stay as they are */
        $set = ['extra' => jenc($x)]; if ($a['rating'] === null && $r['rating'] !== null) $set['rating'] = (int) $r['rating'];
        $a = appSet((int) $a['id'], $set, $by, 'resume', ['file' => (string) ($file['name'] ?? ''), 'from' => 'resume batch']);
        if (trim((string) $r['notes']) !== '') hist($a, $by, 'note', ['note' => (string) $r['notes']]);
    } else {
        $set = ['status' => 'processed', 'processed_at' => $now, 'vetted_by' => $a['vetted_by'] !== '' ? $a['vetted_by'] : $by, 'notes' => (string) $r['notes'], 'extra' => jenc($x)];
        if ($r['rating'] !== null) $set['rating'] = (int) $r['rating'];
        $a = appSet((int) $a['id'], $set, $by, 'processed', ['via' => 'resume batch', 'file' => (string) ($file['name'] ?? '')]);
        $ch = array_keys(array_filter(['email' => (int) $r['send_email'], 'text' => (int) $r['send_text']]));
        /* ticked: the call-list sequence's first step when it is on (its email and text), else the First outreach template */
        if ($ch) { $c = cadence(loc((int) $r['loc_id'])); $queued = $c ? cadQueue($a, $c['steps'][0], $by, $ch) : queueMsg($a, 'outreach', $by, null, null, ['channels' => $ch]); hist($a, $by, 'message queued', ['template' => $c ? 'sequence: ' . $c['steps'][0]['label'] : 'outreach', 'written' => $queued]); }
    }
    q("UPDATE rqueue SET status = 'saved', app_id = ?, saved_by = ?, saved_at = ?, updated = ? WHERE id = ?", [$a['id'], $by, $now, $now, $r['id']]);
    return ['saved' => true, 'id' => (int) $a['id'], 'merged' => !empty($res['merged']), 'queued' => $queued] + (!empty($res['keptBoth']) ? ['keptBoth' => true] : []);
}
/* Remove duplicates in the queue: a resume whose phone or email matches an earlier one in the queue, or someone already on the desk.
   $go false = only count them. Removed as "Duplicate" with what it matched; Restore brings any back. */
function rqDedupe(int $locId, int $batchId, bool $go, string $by): array {
    $rows = all("SELECT * FROM rqueue WHERE loc_id = ? AND status = 'open'" . ($batchId ? ' AND batch_id = ' . $batchId : '') . ' ORDER BY id', [$locId]);
    $seen = []; $plan = []; $nq = 0; $nd = 0;
    foreach ($rows as $r) {
        $keys = array_filter(['phone' => $r['phone'] !== '' ? 'p:' . $r['phone'] : '', 'email' => $r['email'] !== '' ? 'e:' . strtolower($r['email']) : '']);
        $hit = null; foreach ($keys as $what => $k) if (isset($seen[$k])) { $hit = 'same ' . $what . ' as resume #' . $seen[$k] . ' in the queue'; break; }
        if ($hit) { $plan[] = [$r, $hit]; $nq++; continue; }
        foreach ($keys as $k) $seen[$k] = (int) $r['id'];
        if (!$keys) continue;
        $on = one("SELECT id FROM applicants WHERE loc_id = ? AND ((? <> '' AND phone = ?) OR (? <> '' AND email = ?)) ORDER BY id LIMIT 1", [$locId, $r['phone'], $r['phone'], $r['email'], $r['email']]);
        if ($on) { $plan[] = [$r, 'already on the desk as #' . $on['id']]; $nd++; }
    }
    if ($go && $plan) tx(function () use ($plan, $by) { foreach ($plan as [$r, $why]) rqRemoveSet($r, 'Duplicate', $why, $by); });
    return ['count' => count($plan), 'inQueue' => $nq, 'onDesk' => $nd, 'removed' => $go ? count($plan) : 0, 'items' => array_map(fn($x) => ['id' => (int) $x[0]['id'], 'why' => $x[1]], $plan)];
}
