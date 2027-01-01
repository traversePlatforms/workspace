<?php
/* Hiring desk: the round-3 questionnaire and the desk's alerts (9 Dec 2026; Cai Silva's request: her Google Form, inside the desk).
 * Required by lib.php; never opened on its own (404).
 *
 * A questionnaire per location (settings.questionnaire: questions, the round that sends it by itself, days the link works). The applicant gets a
 * private page q/?t=<token> (32 random hex, kept only as its sha256, 7 days by default, linked nowhere), answers once and may change the answers
 * until the link expires. Answers sit on the applicant ("Questionnaire" panel; each question is kept with its answer). When answers come in the
 * interviewer for that round gets an alert in the desk and a held email with the answers; if the round names nobody the location's admins do.
 * Nothing is sent: email sending is off, texting is phase 2, so the invitation, too, waits in the outbox as "held". */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const Q_TYPES = ['short' => 'Short text', 'long' => 'Long text', 'yesno' => 'Yes / no', 'choice' => 'Multiple choice', 'date' => 'Date', 'heading' => 'Section heading (no answer)'];
const Q_MAX = 40;

/* the questions from a request: ids kept (new ones get the next number), types and choices checked */
function qNormalize(array $in, array $cur = []): array {
    $maxN = 0; foreach ($cur as $c) if (preg_match('/^q(\d+)$/', (string) ($c['id'] ?? ''), $m)) $maxN = max($maxN, (int) $m[1]);
    $out = []; $seen = [];
    foreach (array_slice(array_values($in), 0, Q_MAX) as $x) {
        $text = oneLine($x['text'] ?? '', 300); if ($text === '') continue;
        $type = isset(Q_TYPES[$x['type'] ?? '']) ? $x['type'] : 'short';
        $opts = []; if ($type === 'choice') { $opts = array_slice(array_values(array_unique(array_filter(array_map(fn($o) => oneLine($o, 250), (array) ($x['options'] ?? [])), fn($o) => $o !== ''))), 0, 20); if (count($opts) < 2) fail('"' . $text . '": a multiple-choice question needs at least two choices.'); }
        $note = $type === 'heading' ? trim(mb_substr(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u', ' ', (string) ($x['note'] ?? '')) ?? '', 0, 800)) : '';
        $id = (string) ($x['id'] ?? ''); if (!preg_match('/^q\d+$/', $id) || isset($seen[$id])) { $id = 'q' . (++$maxN); }
        $seen[$id] = 1; if (preg_match('/^q(\d+)$/', $id, $m)) $maxN = max($maxN, (int) $m[1]);
        $out[] = ['id' => $id, 'text' => $text, 'type' => $type, 'options' => $opts, 'required' => $type !== 'heading' && !empty($x['required']), 'example' => !empty($x['example'])] + ($type === 'heading' ? ['note' => $note] : []);
    }
    return $out;
}
function qCfg(array $loc): array { return locSettings($loc)['questionnaire']; }

/* ---- the private link ---- */
function qLinkMake(array $a, int $roundId, string $by): array {
    if (in_array($a['status'], ['removed', 'hired', 'left'], true)) fail('Not for someone ' . strtolower(STATUSES[$a['status']]) . '.');
    if (!empty($a['opted_out'])) fail('They opted out of contact.');
    $loc = loc((int) $a['loc_id']); $days = max(1, min(60, (int) qCfg($loc)['days'])); $now = time(); $tok = bin2hex(random_bytes(16));
    q('UPDATE qlinks SET revoked = 1 WHERE app_id = ? AND revoked = 0', [$a['id']]);
    q('INSERT INTO qlinks (app_id, loc_id, round_id, tok_hash, by, at, expires) VALUES (?,?,?,?,?,?,?)', [$a['id'], $a['loc_id'], $roundId, hash('sha256', $tok), $by, $now, $now + $days * 86400]);
    return ['url' => deskBase() . 'q/?t=' . tokPrefix() . $tok, 'expires' => $now + $days * 86400];
}
function qLinkFind(string $tok): ?array {
    if (!preg_match('/^[a-f0-9]{32}$/', $tok)) return null;
    $l = one('SELECT * FROM qlinks WHERE tok_hash = ?', [hash('sha256', $tok)]);
    return $l && !(int) $l['revoked'] && (int) $l['expires'] > time() ? $l : null;
}
/* the round the questionnaire belongs to: the one asked for, else the location's automatic round, else the one they are booked in */
function qRoundFor(array $a, int $roundId = 0): int {
    if ($roundId && one('SELECT id FROM rounds WHERE id = ? AND loc_id = ?', [$roundId, $a['loc_id']])) return $roundId;
    $auto = (int) qCfg(loc((int) $a['loc_id']))['autoRound']; if ($auto) return $auto;
    return (int) (val("SELECT round_id FROM interviews WHERE app_id = ? AND status = 'booked' ORDER BY start LIMIT 1", [$a['id']]) ?? 0);
}
/* write the invitation (the "Round 3 questionnaire" template) to the outbox, held. Returns how many messages */
function qSend(array $a, string $by, int $roundId = 0, bool $auto = false): int {
    $loc = loc((int) $a['loc_id']);
    if (!qCfg($loc)['questions']) { if ($auto) return 0; fail('This location has no questions yet (Admin, Questionnaire).'); }
    if ($auto && (!empty($a['opted_out']) || in_array($a['status'], ['removed', 'hired', 'left'], true))) return 0;
    $rid = qRoundFor($a, $roundId); $lk = qLinkMake($a, $rid, $by); $rn = $rid ? (string) val('SELECT name FROM rounds WHERE id = ?', [$rid]) : '';
    $n = queueMsg(app((int) $a['id']), 'questionnaire', $by, null, null, ['vars' => ['{questionnaire_link}' => $lk['url'], '{round}' => $rn]]);
    hist(app((int) $a['id']), $by, 'questionnaire sent', ['round' => $rn, 'messages' => $n, 'by' => $auto ? 'booked into the round (automatic)' : 'by hand']);
    return $n;
}
/* the private link for a message that carries {questionnaire_link} (queueMsg): made when the message is written. Nothing is made when the
   location has no questions or the person cannot be sent one; the field then stays empty. */
function qLinkForMessage(array $app, ?array $iv, string $by): ?string {
    if (empty($app['id']) || !qCfg(loc((int) $app['loc_id']))['questions']) return null;
    try { return qLinkMake($app, qRoundFor($app, (int) ($iv['round_id'] ?? 0)), $by)['url']; } catch (HireFail) { return null; }
}
/* 9 Dec (Cai): the questionnaire goes INSIDE the booking confirmation of its round ({questionnaire_link} in that round's booked template),
   so when that template carries the link the separate "Round 3 questionnaire" message is not sent as well (no double send). */
function qBookedCarriesLink(int $locId, int $roundId): bool {
    $t = one('SELECT subject, body, text FROM templates WHERE loc_id = ? AND tkey = ?', [$locId, 'booked:' . $roundId]);
    return $t && str_contains($t['subject'] . $t['body'] . $t['text'], '{questionnaire_link}');
}
/* called when someone is booked: the location's automatic round sends it, once (not on a move, not if it was answered) */
function qAutoOnBook(array $a, int $roundId, bool $moved, string $by): void {
    $loc = loc((int) $a['loc_id']); $c = qCfg($loc);
    if ($moved || !$c['questions'] || (int) $c['autoRound'] !== $roundId || qBookedCarriesLink((int) $a['loc_id'], $roundId)) return;
    if (val('SELECT COUNT(*) FROM qanswers WHERE app_id = ? AND round_id = ?', [$a['id'], $roundId])) return;
    if (val('SELECT COUNT(*) FROM qlinks WHERE app_id = ? AND round_id = ? AND revoked = 0 AND expires > ?', [$a['id'], $roundId, time()])) return;
    try { qSend($a, $by, $roundId, true); } catch (HireFail) {}
}

/* ---- the answers ---- */
function qClean(array $qs, array $post): array {
    $ans = []; $errs = [];
    foreach ($qs as $q) {
        if ($q['type'] === 'heading') continue;
        $raw = $post[$q['id']] ?? ''; $v = is_array($raw) ? '' : trim((string) $raw);
        $v = $q['type'] === 'long' ? mb_substr(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u', ' ', $v) ?? '', 0, 3000) : oneLine($v, $q['type'] === 'short' ? 300 : ($q['type'] === 'choice' ? 250 : 100));
        if ($q['type'] === 'date' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) $v = '';
        if ($q['type'] === 'yesno' && !in_array($v, ['Yes', 'No', ''], true)) $v = '';
        if ($q['type'] === 'choice' && !in_array($v, $q['options'], true)) $v = '';
        if ($v === '' && $q['required']) $errs[] = $q['text'];
        $ans[$q['id']] = $v;
    }
    return [$ans, $errs];
}
function qSave(array $link, array $ans): array {
    $a = app((int) $link['app_id']); $loc = loc((int) $a['loc_id']); $qs = qCfg($loc)['questions']; $now = time(); $rid = (int) $link['round_id'];
    $cur = one('SELECT * FROM qanswers WHERE app_id = ? AND round_id = ?', [$a['id'], $rid]);
    if ($cur) q('UPDATE qanswers SET questions = ?, answers = ?, updated = ?, versions = versions + 1 WHERE id = ?', [jenc($qs), jenc($ans), $now, $cur['id']]);
    else q('INSERT INTO qanswers (app_id, loc_id, round_id, questions, answers, at, updated) VALUES (?,?,?,?,?,?,?)', [$a['id'], $a['loc_id'], $rid, jenc($qs), jenc($ans), $now, $now]);
    q('UPDATE qlinks SET uses = uses + 1 WHERE id = ?', [$link['id']]);
    $rn = $rid ? (string) val('SELECT name FROM rounds WHERE id = ?', [$rid]) : '';
    hist($a, 'Applicant (questionnaire)', $cur ? 'questionnaire answers changed' : 'questionnaire answered', ['round' => $rn]);
    q('UPDATE applicants SET updated = ? WHERE id = ?', [$now, $a['id']]);
    qTell($a, $loc, $rid, $rn, $qs, $ans, (bool) $cur);
    return ['updated' => (bool) $cur];
}
/* who gets told: the people who run that round (its "who runs it" names, or whoever is down for their booked interview); else the location's admins */
function qWho(array $a, int $rid): array {
    $who = $rid ? (string) (roundCfg(one('SELECT * FROM rounds WHERE id = ?', [$rid]) ?? ['cfg' => '{}'])['who'] ?? '') : '';
    $iv = one("SELECT done_by FROM interviews WHERE app_id = ? AND round_id = ? AND status = 'booked' ORDER BY start LIMIT 1", [$a['id'], $rid]); if ($iv && trim((string) $iv['done_by']) !== '') $who .= ',' . $iv['done_by'];
    $ppl = all("SELECT DISTINCT p.* FROM people p JOIN roles r ON r.person_id = p.id WHERE p.active = 1 AND r.loc_id = ? AND r.role IN ('interviewer', 'admin')", [$a['loc_id']]);
    $hit = array_values(array_filter($ppl, fn($p) => $who !== '' && runsIt($who, (string) $p['name'])));
    if ($hit) return $hit;
    $adm = all("SELECT p.* FROM people p JOIN roles r ON r.person_id = p.id WHERE p.active = 1 AND r.loc_id = ? AND r.role = 'admin' GROUP BY p.id", [$a['loc_id']]);
    return $adm ?: all('SELECT * FROM people WHERE owner = 1 AND active = 1');   /* no admin named at the location: the owner */
}
function qText(array $qs, array $ans): string {
    $o = ''; foreach ($qs as $q) if ($q['type'] === 'heading') $o .= '== ' . trim($q['text']) . " ==\n\n"; else $o .= $q['text'] . "\n  " . (($ans[$q['id']] ?? '') !== '' ? str_replace("\n", "\n  ", (string) $ans[$q['id']]) : '(no answer)') . "\n\n"; return rtrim($o);
}
function qTell(array $a, array $loc, int $rid, string $rn, array $qs, array $ans, bool $again): void {
    $now = time(); $to = qWho($a, $rid);
    foreach ($to as $p) {
        q('INSERT INTO alerts (person_id, loc_id, app_id, at, kind, text) VALUES (?,?,?,?,?,?)', [$p['id'], $a['loc_id'], $a['id'], $now, 'questionnaire', $a['name'] . ($again ? ' changed their questionnaire answers' : ' answered the questionnaire') . ($rn !== '' ? ' (' . $rn . ')' : '') . '.']);
        $subject = 'Questionnaire ' . ($again ? 'answers changed' : 'answers') . ': ' . $a['name'] . ($rn !== '' ? ' (' . $rn . ')' : '');
        $body = "Hi " . firstName((string) $p['name']) . ",\n\n" . $a['name'] . ($again ? ' changed their answers' : ' answered the questionnaire') . ($rn !== '' ? ' for ' . $rn : '') . " with " . $loc['name'] . ":\n\n" . qText($qs, $ans) . "\n\nThe answers are also on their profile in the Hiring desk.\n\nThanks,\n" . $loc['name'];
        $st = 'held: email sending is off (phase 1)';
        q('INSERT INTO outbox (app_id, loc_id, at, by, trig, channel, dest, subject, body, due_at, status, iv_id, attach_name, attach) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [$a['id'], $a['loc_id'], $now, 'Hiring desk', 'questionnaire-answers', 'email', $p['email'], $subject, $body, $now, $st, null, '', '']);
        logLine('outbox.log', ['at' => $now, 'app' => (int) $a['id'], 'loc' => (int) $a['loc_id'], 'trig' => 'questionnaire-answers', 'channel' => 'email', 'due' => $now, 'status' => $st]);
    }
}
/* what the profile shows */
function qDetail(array $a): array {
    $loc = loc((int) $a['loc_id']); $c = qCfg($loc);
    $rows = array_map(function ($r) { $qs = json_decode((string) $r['questions'], true) ?: []; $an = json_decode((string) $r['answers'], true) ?: [];
        return ['round' => $r['round_id'] ? (string) val('SELECT name FROM rounds WHERE id = ?', [$r['round_id']]) : '', 'at' => (int) $r['at'], 'updated' => (int) $r['updated'], 'versions' => (int) $r['versions'],
            'items' => array_map(fn($q) => ['q' => $q['text'], 'type' => $q['type'], 'a' => (string) ($an[$q['id']] ?? '')], $qs)]; }, all('SELECT * FROM qanswers WHERE app_id = ? ORDER BY id', [$a['id']]));
    $lk = one('SELECT at, expires, revoked FROM qlinks WHERE app_id = ? ORDER BY id DESC LIMIT 1', [$a['id']]);
    return ['configured' => (bool) $c['questions'], 'rows' => $rows, 'link' => $lk ? ['at' => (int) $lk['at'], 'expires' => (int) $lk['expires'], 'live' => !(int) $lk['revoked'] && (int) $lk['expires'] > time()] : null];
}

/* ---- the desk's alerts ---- */
function alertsFor(array $me): array {
    /* in demo the owner sees every made-up alert (the owner is not one of the made-up staff) */
    $w = isDemo() && !empty($me['owner']) ? ['1 = 1', []] : ['person_id = ?', [$me['id']]];
    /* 1 Jan 2027 (the QR check-in): a check-in alert carries its interview (for "Mark showed" while it is still booked); a walk-in its typed phone or email */
    $rows = all("SELECT l.id, l.loc_id, l.app_id, l.at, l.kind, l.text, l.seen, l.iv_id, l.ref, i.status AS iv_status FROM alerts l LEFT JOIN interviews i ON i.id = l.iv_id WHERE " . str_replace('person_id', 'l.person_id', $w[0]) . " ORDER BY l.id DESC LIMIT 30", $w[1]);
    return ['unseen' => (int) val("SELECT COUNT(*) FROM alerts WHERE $w[0] AND seen = 0", $w[1]), 'alerts' => array_map(fn($r) => ['id' => (int) $r['id'], 'app_id' => (int) $r['app_id'], 'loc_id' => (int) $r['loc_id'], 'at' => (int) $r['at'], 'kind' => $r['kind'], 'text' => $r['text'], 'seen' => (int) $r['seen'],
        'iv' => $r['iv_id'] === null ? null : (int) $r['iv_id'], 'ivStatus' => $r['iv_status'], 'ref' => $r['kind'] === 'walkin' ? (string) $r['ref'] : ''], $rows)];
}

/* ---- the fallback: the Google Form's CSV export (Admin, Questionnaire). Columns are matched to the questions by their words; people by email, then phone ---- */
function qImport(int $locId, array $rows, bool $go, string $by): array {
    $loc = loc($locId); $qs = array_values(array_filter(qCfg($loc)['questions'], fn($q) => $q['type'] !== 'heading')); if (!$qs) fail('Add the questions first (they are matched by their words).');
    $head = array_map(fn($h) => normName((string) $h), $rows[0]); $col = [];
    foreach ($qs as $q) { $k = normName($q['text']); foreach ($head as $i => $h) if ($h === $k) { $col[$q['id']] = $i; break; } }
    $ei = null; $pi = null; foreach ($rows[0] as $i => $h) { if ($ei === null && preg_match('/e-?mail/i', (string) $h)) $ei = $i; if ($pi === null && preg_match('/phone|mobile|cell/i', (string) $h)) $pi = $i; }
    if ($ei === null && $pi === null) fail('The file needs an email or a phone column to match people.');
    $rid = (int) qCfg($loc)['autoRound']; $out = ['matched' => 0, 'unmatched' => [], 'questionsFound' => count($col), 'questionsMissing' => array_values(array_map(fn($q) => $q['text'], array_filter($qs, fn($q) => !isset($col[$q['id']]))))];
    foreach (array_slice($rows, 1) as $r) {
        $em = $ei !== null ? normEmail((string) ($r[$ei] ?? '')) : ''; $ph = $pi !== null ? normPhone((string) ($r[$pi] ?? '')) : ''; $a = null;
        if ($em !== '') $a = one('SELECT * FROM applicants WHERE loc_id = ? AND email = ? COLLATE NOCASE ORDER BY id DESC LIMIT 1', [$locId, $em]);
        if (!$a && $ph !== '') $a = one('SELECT * FROM applicants WHERE loc_id = ? AND phone = ? ORDER BY id DESC LIMIT 1', [$locId, $ph]);
        if (!$a) { $out['unmatched'][] = $em ?: ($ph ?: '(no email or phone)'); continue; }
        $out['matched']++; if (!$go) continue;
        $ans = []; foreach ($qs as $q) { $v = isset($col[$q['id']]) ? trim((string) ($r[$col[$q['id']]] ?? '')) : ''; $ans[$q['id']] = $q['type'] === 'long' ? mb_substr($v, 0, 3000) : oneLine($v, 300); }
        $now = time(); $cur = one('SELECT * FROM qanswers WHERE app_id = ? AND round_id = ?', [$a['id'], $rid]);
        if ($cur) q('UPDATE qanswers SET questions = ?, answers = ?, updated = ?, versions = versions + 1 WHERE id = ?', [jenc($qs), jenc($ans), $now, $cur['id']]);
        else q('INSERT INTO qanswers (app_id, loc_id, round_id, questions, answers, at, updated) VALUES (?,?,?,?,?,?,?)', [$a['id'], $locId, $rid, jenc($qs), jenc($ans), $now, $now]);
        hist($a, $by, 'questionnaire answers imported', ['from' => 'the Google Form CSV']);
    }
    $out['unmatched'] = array_slice($out['unmatched'], 0, 50); return $out;
}
