<?php
/* SOLAREXIT-CALLS-BEGIN (the build inserts what follows into the solarexit edition's rounds.php only; this first line and the opening tag stay out)
 * ---- the call list (solarexit only, 2026-12-11) ----------------------------------------------------------------------------------
 * Matthew, 11 Dec 2026: the call center (Revlution) works our scored solar homes inside the app, every call logged on the house.
 * Built by traverse/editions/solarexit/ (calls-api.php, calls-page.js, calls.css) and applied by solarexit.cjs to this edition only.
 * Files, in the edition's private folder beside public_html (never served):
 *   calllist/homes.json    the scored homes (solarexit-calls.mjs homes): rank, score, reasons, owner, permit and sale months, installer
 *   calllist/phones.json   the phone lookup's numbers per home (solarexit-calls.mjs phones <file.csv>): number, type, registry flag
 *   calllist/calls.log     one line per call logged here, append-only: { id, r, out, n, note, fu, by, at }
 * Both json files are replaced whole by an import; calls.log never is, so a re-import keeps every call and every "Do not call".
 *   calllist  GET   every home in score order with its numbers (none on a Do not call home; registry numbers held back) and its calls
 *   calllog   POST  {id, out, n?, note?, fu?}: one call, by whoever is signed in, now
 * Who: admins, managers, sales reps and setters (an edition's crew accounts); never a technician. Nothing is sent anywhere: no texts,
 * no emails, no dialer. A call is placed by the caller's own phone (tel: link). */
const SXC_OUT = ['noanswer' => 'No answer', 'voicemail' => 'Left voicemail', 'interested' => 'Talked, interested', 'notinterested' => 'Talked, not interested',
    'callback' => 'Call back on a date', 'appt' => 'Appointment set', 'wrong' => 'Wrong number', 'dnc' => 'Do not call'];
function sxcDir(): string { return dirname(__DIR__, 2) . '/traverse-solarexit-private/calllist'; }
function sxcMay(): bool { global $role; return in_array((string) $role, ['admin', 'manager', 'crew'], true) && edSub() !== 'tech'; }
function sxcJson(string $f): array { $j = json_decode((string) @file_get_contents(sxcDir() . '/' . $f), true); return is_array($j) ? $j : []; }
/** every call, by home id, oldest first */
function sxcCalls(): array {
    $by = []; $f = sxcDir() . '/calls.log';
    if (is_readable($f) && ($fh = @fopen($f, 'r'))) {
        while (($line = fgets($fh)) !== false) { $r = json_decode(trim($line), true); if (is_array($r) && isset($r['id'], $r['out'])) $by[(string) $r['id']][] = $r; }
        fclose($fh);
    }
    return $by;
}
/** one home as the page gets it: its numbers (none when anyone logged Do not call; a number on the registry as a flag only), its calls */
function sxcRow(array $h, array $phones, array $calls): array {
    $id = (string) ($h['id'] ?? ''); $cs = $calls[$id] ?? [];
    $dnc = false; $wrong = [];
    foreach ($cs as $c) { if (($c['out'] ?? '') === 'dnc') $dnc = true; if (($c['out'] ?? '') === 'wrong' && !empty($c['n'])) $wrong[(string) $c['n']] = (string) ($c['by'] ?? ''); }
    $ph = [];
    if (!$dnc) foreach ((array) ($phones[$id] ?? []) as $p) {
        $n = (string) ($p['n'] ?? ''); if (!preg_match('/^\d{10}$/D', $n)) continue;
        if (!empty($p['dnc'])) { $ph[] = ['n' => '', 'reg' => 1, 't' => (string) ($p['t'] ?? '')]; continue; }   /* on the Do Not Call registry: never shown, never a Call link */
        $ph[] = ['n' => $n, 't' => (string) ($p['t'] ?? '')] + (isset($wrong[$n]) ? ['wrong' => $wrong[$n] ?: 1] : []);
    }
    return array_intersect_key($h, array_flip(['id', 'r', 'a', 'rank', 'score', 'why', 'fn', 'ln', 'addr', 'city', 'zip', 'pm', 'sm', 'inst', 'town', 'tl', 'occ', 'kind']))
        + ['ph' => $ph, 'dnc' => $dnc, 'calls' => array_map(fn($c) => array_intersect_key($c, array_flip(['out', 'n', 'note', 'fu', 'by', 'at'])), $cs)];
}
if ($action === 'calllist' || $action === 'calllog') {
    if (!sxcMay()) fail('The call list is not part of this role.', 403);
    $H = sxcJson('homes.json'); $homes = (array) ($H['homes'] ?? []);
    $P = sxcJson('phones.json'); $phones = (array) ($P['homes'] ?? []);
    if ($action === 'calllist') {
        $calls = sxcCalls();
        out(['ok' => true, 'built' => (string) ($H['built'] ?? ''), 'phonesBuilt' => (string) ($P['built'] ?? ''), 'phonesHomes' => count($phones),
            'outcomes' => SXC_OUT, 'today' => date('Y-m-d'), 'homes' => array_map(fn($h) => sxcRow((array) $h, $phones, $calls), $homes)]);
    }
    if (!$isPost) fail('POST required', 405);
    $id = (string) ($body['id'] ?? '');
    $home = null; foreach ($homes as $h) if ((string) ($h['id'] ?? '') === $id) { $home = (array) $h; break; }
    if ($home === null) fail('That home is not on the call list.', 404);
    $o = (string) ($body['out'] ?? '');
    if (!isset(SXC_OUT[$o])) fail('Pick what happened on the call.');
    $calls = sxcCalls(); $row0 = sxcRow($home, $phones, $calls);
    if ($row0['dnc']) fail('This home asked not to be called. Its numbers stay hidden.', 409);
    $n = preg_replace('/\D/', '', (string) ($body['n'] ?? '')); if (strlen($n) === 11 && $n[0] === '1') $n = substr($n, 1);
    if ($n !== '' && !in_array($n, array_column($row0['ph'], 'n'), true)) fail('That number is not on this home.');
    if ($o === 'wrong' && $n === '' && count(array_filter($row0['ph'], fn($p) => $p['n'] !== '')) > 1) fail('Pick which number was wrong.');
    if ($o === 'wrong' && $n === '') { foreach ($row0['ph'] as $p) if ($p['n'] !== '') { $n = $p['n']; break; } }
    $fu = (string) ($body['fu'] ?? '');
    if ($fu !== '' && (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $fu, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1]))) fail('That is not a real date.');
    if ($o === 'callback' && $fu === '') fail('Pick the day to call back.');
    if ($fu !== '' && $fu < date('Y-m-d')) fail('Pick today or a later day to follow up.');
    $note = trim((string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', str_replace("\r\n", "\n", (string) ($body['note'] ?? ''))));
    $note = function_exists('mb_substr') ? mb_substr($note, 0, 500, 'UTF-8') : substr($note, 0, 500);
    $row = ['id' => $id, 'r' => (string) ($home['r'] ?? ''), 'out' => $o, 'n' => $n, 'note' => $note, 'fu' => $fu, 'by' => (string) $me, 'at' => time()];
    if (!appendLine(sxcDir() . '/calls.log', $row)) fail('Could not save that. Try again.', 500);
    @chmod(sxcDir() . '/calls.log', 0600);
    out(['ok' => true, 'home' => sxcRow($home, $phones, sxcCalls())]);
}
/* SOLAREXIT-CALLS-END */
