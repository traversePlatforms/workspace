<?php
/* Hiring desk: the Blank and ADA export versions (17 Dec 2026; Matthew, for Cai Silva: "we should have the blank version, the demo version,
 * and then the export version. So she can compare it with her current system ... Make sure that none of it has sending functionality that
 * would cause an email or something go out"). SPEC: matthew/hiring-system/SPEC.md, "Versions". Required by hire.php; never opened on its own.
 *
 * Each version is its own store (lib.php, storeDir()): hiring-data/blank/ and hiring-data/ada/, each with its own hire.sqlite, files and
 * logs. The real hire.sqlite is never opened from them. What they start from:
 *   setupSnapshot()  run in the REAL store only (the version switch, from the real desk, and `php hire.php setupsnap`): the locations with
 *                    their settings, rounds, templates and schedules (no applicants, no people, no history) into
 *                    hiring-data/store-setup.json (0600). The other versions read that file, never the real database.
 *   storeReset()     empties Blank or ADA export and sets it up from that snapshot (or, with none yet, a new "Surge – Englewood" with
 *                    Cai's templates, as a new office would start); for ADA export it then imports the newest
 *                    hiring-data/imports/ada-export-*.csv (adaImport()).
 *   adaImport()      one row per contact, placed by its tags (ADA_RULES, most advanced first); every original tag kept on the person
 *                    (applicants.tags: shown and searched); duplicates inside the file (same phone or email) merged into the first.
 * NOTHING SENDS from either: queueMsg() marks their outbox rows "never sends", the scheduler is always a dry run there, the AI read is off,
 * and the import itself writes no messages at all. The export holds real people's details: counts only in every log and command output. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

function setupFile(): string { return DATA_DIR . '/store-setup.json'; }
/* the real desk's setup, for Blank and ADA export to start from (real store only) */
function setupSnapshot(): array {
    if (!isReal()) throw new LogicException('setupSnapshot outside the real store');
    $locs = all('SELECT * FROM locations ORDER BY id'); $out = ['at' => time(), 'build' => HIRE_BUILD, 'locations' => []];
    foreach ($locs as $l) {
        $out['locations'][] = ['id' => (int) $l['id'], 'slug' => $l['slug'], 'name' => $l['name'], 'settings' => json_decode((string) $l['settings'], true) ?: [],
            'rounds' => array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'pos' => (int) $r['pos'], 'cfg' => $r['cfg'], 'active' => (int) $r['active']], all('SELECT * FROM rounds WHERE loc_id = ? ORDER BY id', [$l['id']])),
            'templates' => all('SELECT tkey, name, subject, body, text, text_on FROM templates WHERE loc_id = ? ORDER BY tkey', [$l['id']]),
            'schedules' => all('SELECT name, active, cfg FROM schedules WHERE loc_id = ? ORDER BY id', [$l['id']])];
    }
    $out['kv'] = []; foreach (all("SELECT k, v FROM kv WHERE k LIKE 'surge.%' OR k = 'desk.base'") as $r) $out['kv'][$r['k']] = json_decode((string) $r['v'], true);
    $f = setupFile(); $t = $f . '.tmp' . bin2hex(random_bytes(3)); file_put_contents($t, jenc($out)); @chmod($t, 0600); rename($t, $f);
    return ['locations' => count($out['locations']), 'templates' => array_sum(array_map(fn($l) => count($l['templates']), $out['locations']))];
}
function setupLoad(): ?array { $j = json_decode((string) @file_get_contents(setupFile()), true); return is_array($j) && !empty($j['locations']) ? $j : null; }
function storeSeeded(): bool { return (int) val('SELECT COUNT(*) FROM locations') > 0; }
/* the newest ADA export waiting in hiring-data/imports/ (0600, never served) */
function adaFile(): string { $f = glob(DATA_DIR . '/imports/ada-export-*.csv') ?: []; sort($f); return $f ? (string) end($f) : ''; }

/* empty Blank or ADA export and set it up again */
function storeReset(string $st, ?int $now = null): array {
    if (!in_array($st, ['blank', 'ada'], true) || storeName() !== $st || dataDir() !== storeDir($st) || dataDir() === DATA_DIR) throw new LogicException('storeReset outside its store');
    $now ??= time(); $snap = setupLoad();
    $out = tx(function () use ($snap, $now, $st) {
        foreach (['people', 'roles', 'sessions', 'tries', 'locations', 'rounds', 'applicants', 'files', 'history', 'calls', 'interviews', 'outbox', 'templates', 'spend', 'mailin', 'booklinks', 'rbatches', 'rqueue', 'qlinks', 'qanswers', 'alerts', 'schedules', 'schedruns', 'inbox'] as $t) q("DELETE FROM $t");
        q("DELETE FROM kv WHERE k <> 'schema.v'");
        rmTree(dataDir() . '/files'); rmTree(dataDir() . '/mail');
        foreach (['audit.log', 'outbox.log'] as $f) @unlink(dataDir() . '/' . $f);
        if ($snap) {
            foreach ($snap['locations'] as $l) {
                q('INSERT INTO locations (id, slug, name, settings, at) VALUES (?,?,?,?,?)', [$l['id'], $l['slug'], $l['name'], jenc($l['settings']), $now]);
                foreach ($l['rounds'] as $r) q('INSERT INTO rounds (id, loc_id, name, pos, cfg, active) VALUES (?,?,?,?,?,?)', [$r['id'], $l['id'], $r['name'], $r['pos'], $r['cfg'], $r['active']]);
                foreach ($l['templates'] as $t) q('INSERT INTO templates (loc_id, tkey, name, subject, body, text, text_on) VALUES (?,?,?,?,?,?,?)', [$l['id'], $t['tkey'], $t['name'], $t['subject'], $t['body'], $t['text'], $t['text_on']]);
                foreach ($l['schedules'] as $sc) q('INSERT INTO schedules (loc_id, name, active, cfg, by, at, updated) VALUES (?,?,?,?,?,?,?)', [$l['id'], $sc['name'], $sc['active'], $sc['cfg'], 'copied from the real desk', $now, $now]);
                tplDefaults((int) $l['id']);
            }
            foreach ((array) ($snap['kv'] ?? []) as $k => $v) kvSet((string) $k, $v);
            $from = 'the real desk\'s setup of ' . date('Y-m-d H:i', (int) $snap['at']);
        } else {
            $id = locCreate('Surge – Englewood', ['tz' => 'America/Denver'], STORES[$st] . ' version'); surgeTemplatesApply($id, STORES[$st] . ' version', true); surgeTemplatesAdd8($id, STORES[$st] . ' version');
            $from = 'a new Surge – Englewood (no snapshot of the real desk yet)';
        }
        kvSet('store.from', $from);
        return ['from' => $from];
    });
    if ($st === 'ada') { $f = adaFile(); $out['import'] = $f !== '' ? adaImport($f, $now) : ['rows' => 0, 'note' => 'no export file in hiring-data/imports/']; }
    $out['totals'] = ['locations' => (int) val('SELECT COUNT(*) FROM locations'), 'templates' => (int) val('SELECT COUNT(*) FROM templates'), 'applicants' => (int) val('SELECT COUNT(*) FROM applicants'), 'outbox' => (int) val('SELECT COUNT(*) FROM outbox')];
    logLine('audit.log', ['at' => time(), 'by' => STORES[$st] . ' reset', 'kind' => 'version reset', 'store' => $st, 'from' => $out['from']] + $out['totals']);
    return $out;
}

/* ---- the ADA export ----
   Its columns: Contact Id, First Name, Last Name, Phone, Email, Business Name, Created, Last Activity, Tags. Tags: comma-separated.
   ADA_RULES: the first rule whose tag a person carries places them (most advanced first). Every tag is kept on the person either way.
   Cai (17 Dec, by phone): "the tags ... should tell you where in the loop they are ... day 1 day 2 day 3 ... so that we know where to place
   people so they aren't all in the open". The export has NO hired / fired / moved tags: no one is placed as brought on board or left. */
const ADA_RULES = [
    ['rejected', ['rejected'], 'removed', 'Not a fit'],
    ['declined', ['declined'], 'removed', 'Not interested'],
    ['noavail', ['no availability'], 'removed', 'No availability'],
    ['duplicate', ['duplicate'], 'removed', 'Duplicate'],
    ['hold', ['on hold'], 'hold', ''],
    ['resched', ['reschedule requested', 'management reschedule', 'weather reschedules', 'rescheduled', 'cancelled'], 'resched', ''],
    ['noshow2', ['no show x 2'], 'noshow', ''],
    ['noshow', ['no show'], 'noshow', ''],
    ['confirmed', ['confirmed', 'todays appointments'], 'booked', 'confirmed'],
    ['unconfirmed', ['unconfirmed'], 'booked', 'unconfirmed'],
    ['responded', ['responded'], 'responded', ''],
    ['react', ['ada reactivation', 'open reactivations'], 'react', ''],
    ['noresponse', ['charity- no response', 'no response'], 'removed', 'No response'],
    ['day4', ['day 4'], 'lm', 'lm3'],
    ['day2', ['day 2'], 'lm', 'lm2'],
    ['day1', ['day 1'], 'lm', 'lm1'],
];
/* where each rule lands, in the desk's words (SPEC, the mapping table) */
const ADA_PLACED = ['rejected' => 'Removed: Not a fit', 'declined' => 'Removed: Not interested', 'noavail' => 'Removed: No availability', 'duplicate' => 'Removed: Duplicate',
    'hold' => 'On hold (no date)', 'resched' => 'Call list, New / Open (needs a new interview time)', 'noshow2' => 'No-show (twice)', 'noshow' => 'No-show',
    'confirmed' => 'Booked, date unknown (confirmed in ADA)', 'unconfirmed' => 'Booked, date unknown (unconfirmed in ADA)', 'responded' => 'Call list, New / Open (replied in ADA)',
    'react' => 'Call list, Reactivation', 'noresponse' => 'Removed: No response', 'day4' => 'Call list, LM3 (ADA Day 4, the last day step)', 'day2' => 'Call list, LM2 (Day 2)',
    'day1' => 'Call list, LM1 (Day 1)', 'new' => 'New to process (no state tag)'];
/* tags that say where they came from (the source field); the rest are kept as tags only */
const ADA_SOURCES = ['fb-eventstaff' => 'Facebook ads', 'fb-clientrep' => 'Facebook ads', 'fb ad' => 'Facebook ads', 'meta' => 'Facebook ads', 'estream' => 'eStream', 'upload' => 'Import'];
function adaTags(string $t): array { $o = []; foreach (explode(',', $t) as $x) { $x = trim(preg_replace('/\s+/', ' ', $x) ?? ''); if ($x !== '' && !in_array(strtolower($x), array_map('strtolower', $o), true)) $o[] = mb_substr($x, 0, 60); } return $o; }
function adaPlace(array $tags): array {
    $lt = array_map('strtolower', $tags);
    foreach (ADA_RULES as [$k, $want, $kind, $arg]) if (array_intersect($want, $lt)) return ['key' => $k, 'kind' => $kind, 'arg' => $arg, 'tag' => implode(', ', array_values(array_intersect($want, $lt)))];
    return ['key' => 'new', 'kind' => 'new', 'arg' => '', 'tag' => ''];
}
function adaTime(string $s, DateTimeZone $tz): ?int {
    $s = trim($s); if ($s === '') return null;
    $d = DateTimeImmutable::createFromFormat(DATE_ATOM, $s) ?: DateTimeImmutable::createFromFormat('M d Y h:i A', $s, $tz) ?: DateTimeImmutable::createFromFormat('M j Y g:i A', $s, $tz);
    if (!$d) { try { $d = new DateTimeImmutable($s, $tz); } catch (Throwable) { return null; } }
    return $d->getTimestamp();
}
/* the import itself (ADA export store only). Returns counts only. */
function adaImport(string $file, ?int $now = null): array {
    if (storeName() !== 'ada') throw new LogicException('adaImport outside the ADA export store');
    $now ??= time(); $fh = @fopen($file, 'r'); if (!$fh) return ['rows' => 0, 'note' => 'the export file could not be read'];
    $head = fgetcsv($fh, null, ',', '"', '') ?: []; $head = array_map(fn($h) => strtolower(trim(preg_replace('/^\xEF\xBB\xBF/', '', (string) $h) ?? '')), $head);
    $col = fn(string $n) => ($i = array_search($n, $head, true)) === false ? null : $i;
    $C = ['id' => $col('contact id'), 'first' => $col('first name'), 'last' => $col('last name'), 'phone' => $col('phone'), 'email' => $col('email'), 'biz' => $col('business name'), 'created' => $col('created'), 'lastact' => $col('last activity'), 'tags' => $col('tags')];
    if ($C['first'] === null && $C['last'] === null && $C['email'] === null && $C['phone'] === null) { fclose($fh); return ['rows' => 0, 'note' => 'no name, phone or email column']; }
    $loc = one('SELECT * FROM locations ORDER BY id LIMIT 1'); if (!$loc) { fclose($fh); return ['rows' => 0, 'note' => 'no location']; }
    $tz = tzOf($loc); $lid = (int) $loc['id']; $r1 = (int) (val('SELECT id FROM rounds WHERE loc_id = ? AND active = 1 ORDER BY pos, id LIMIT 1', [$lid]) ?? 0);
    $get = fn(array $r, string $k) => $C[$k] === null ? '' : trim((string) ($r[$C[$k]] ?? ''));
    /* read and merge duplicates first (same phone or same email = one person; their tags joined; the earliest Created kept) */
    $P = []; $byPhone = []; $byEmail = []; $n = ['rows' => 0, 'merged' => 0, 'noContact' => 0, 'badPhone' => 0, 'noTags' => 0];
    while (($r = fgetcsv($fh, null, ',', '"', '')) !== false) {
        if (count($r) === 1 && trim((string) $r[0]) === '') continue;
        $n['rows']++;
        $name = oneLine(trim($get($r, 'first') . ' ' . $get($r, 'last')), 120); $rawPh = $get($r, 'phone'); $ph = normPhone($rawPh); $em = normEmail($get($r, 'email'));
        if ($rawPh !== '' && $ph === '') $n['badPhone']++;
        $tags = adaTags($get($r, 'tags')); if (!$tags) $n['noTags']++;
        $cr = adaTime($get($r, 'created'), $tz) ?? $now; $la = adaTime($get($r, 'lastact'), $tz);
        $k = ($ph !== '' && isset($byPhone[$ph])) ? $byPhone[$ph] : (($em !== '' && isset($byEmail[$em])) ? $byEmail[$em] : null);
        if ($k !== null) {
            $n['merged']++; $p = &$P[$k];
            $p['tags'] = adaTags(implode(',', array_merge($p['tags'], $tags))); $p['created'] = min($p['created'], $cr); $p['last'] = max((int) $p['last'], (int) $la) ?: null;
            if ($p['phone'] === '' && $ph !== '') { $p['phone'] = $ph; $byPhone[$ph] = $k; } if ($p['email'] === '' && $em !== '') { $p['email'] = $em; $byEmail[$em] = $k; }
            if ($p['name'] === '' && $name !== '') $p['name'] = $name; $p['ids'][] = $get($r, 'id'); unset($p); continue;
        }
        if ($ph === '' && $em === '') $n['noContact']++;
        $P[] = ['name' => $name, 'phone' => $ph, 'email' => $em, 'tags' => $tags, 'created' => $cr, 'last' => $la, 'ids' => [$get($r, 'id')], 'biz' => $get($r, 'biz')];
        $k = array_key_last($P); if ($ph !== '') $byPhone[$ph] = $k; if ($em !== '') $byEmail[$em] = $k;
    }
    fclose($fh);
    $placed = array_fill_keys(array_keys(ADA_PLACED), 0); $src = [];
    $base = basename($file);
    tx(function () use ($P, $lid, $r1, $now, $base, &$placed, &$src) {
        $ins = db()->prepare('INSERT INTO applicants (loc_id, name, phone, email, job, source, source_detail, city, zip, applied_at, status, round_id, owner, notes, next_at, tries, removed_reason, prev_status, processed_at, booked_by, extra, created, updated, hold_until, hold_note, hold_note_at, hold_note_by, react_at, react_n, tags)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
        $hist = db()->prepare('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)');
        $call = db()->prepare('INSERT INTO calls (app_id, loc_id, at, by, outcome, note) VALUES (?,?,?,?,?,?)');
        foreach ($P as $p) {
            $pl = adaPlace($p['tags']); $placed[$pl['key']]++;
            $lt = array_map('strtolower', $p['tags']); $srcTags = array_values(array_filter($p['tags'], fn($t) => isset(ADA_SOURCES[strtolower($t)])));
            $source = $srcTags ? ADA_SOURCES[strtolower($srcTags[0])] : 'ADA import'; $src[$source] = ($src[$source] ?? 0) + 1;
            $at = (int) $p['created']; $last = $p['last'] !== null ? max($at, (int) $p['last']) : $at;
            $A = ['status' => 'new', 'round_id' => null, 'removed_reason' => '', 'processed_at' => null, 'tries' => 0, 'hold_until' => null, 'hold_note' => '', 'hold_note_at' => null, 'hold_note_by' => '', 'react_at' => null, 'react_n' => 0];
            $x = ['ada' => ['contact' => array_values(array_filter($p['ids'])), 'file' => $base, 'placed' => ADA_PLACED[$pl['key']], 'by' => $pl['tag'], 'last' => $p['last']]];
            $callRow = null;
            switch ($pl['kind']) {
                case 'removed': $A['status'] = 'removed'; $A['removed_reason'] = $pl['arg']; break;
                case 'hold': $A['status'] = 'hold'; $A['hold_note'] = 'On hold in ADA (tag "' . $pl['tag'] . '")'; $A['hold_note_at'] = $last; $A['hold_note_by'] = 'ADA import'; break;
                case 'resched': $A['status'] = 'contacting'; $callRow = ['callback', 'ADA: ' . $pl['tag'] . ' (needs a new interview time)']; break;
                case 'noshow': $A['status'] = 'noshow'; $A['round_id'] = $r1 ?: null; if ($pl['key'] === 'noshow2') $x['ada']['noshows'] = 2; break;
                case 'booked': $A['status'] = 'booked'; $A['round_id'] = $r1 ?: null; $x['ada']['booked'] = $pl['arg']; break;
                case 'responded': $A['status'] = 'contacting'; $callRow = ['callback', 'ADA: responded (replied)']; break;
                case 'react': $A['status'] = 'react'; $A['react_at'] = max($at + 1, $last); $A['react_n'] = 1; break;
                case 'lm': $A['status'] = 'contacting'; $A['tries'] = (int) substr($pl['arg'], 2); $callRow = [$pl['arg'], 'ADA: ' . $pl['tag']]; break;
            }
            if ($A['status'] !== 'new') $A['processed_at'] = $at;
            $ins->execute([$lid, $p['name'], $p['phone'], $p['email'], '', $source, implode(', ', $srcTags), '', '', $at, $A['status'], $A['round_id'], '', '', null, $A['tries'], $A['removed_reason'], '', $A['processed_at'], '',
                jenc($x), $at, $last, $A['hold_until'], $A['hold_note'], $A['hold_note_at'], $A['hold_note_by'], $A['react_at'], $A['react_n'], implode(', ', $p['tags'])]);
            $id = (int) db()->lastInsertId();
            $hist->execute([$id, $lid, $at, 'ADA import', 'imported from ADA', jenc(['file' => $base, 'tags' => implode(', ', $p['tags']), 'placed' => ADA_PLACED[$pl['key']]] + ($pl['tag'] !== '' ? ['by tag' => $pl['tag']] : []))]);
            if ($callRow) $call->execute([$id, $lid, $last, 'ADA import', $callRow[0], $callRow[1]]);
        }
    });
    $out = ['rows' => $n['rows'], 'people' => count($P), 'mergedDuplicates' => $n['merged'], 'noPhoneOrEmail' => $n['noContact'], 'phoneNotUsable' => $n['badPhone'], 'noTags' => $n['noTags'], 'placed' => $placed, 'source' => $src, 'file' => $base];
    kvSet('ada.import', ['at' => time()] + $out);
    logLine('audit.log', ['at' => time(), 'by' => 'ADA import', 'kind' => 'ada import'] + $out);
    return $out;
}
/* fill (or fill again) the version this request is in: Demo from its seed, Blank and ADA export from the snapshot */
function storeFill(string $st): array { return $st === 'demo' ? demoReset() : storeReset($st); }
