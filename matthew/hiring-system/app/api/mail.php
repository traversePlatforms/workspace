<?php
/* Hiring desk: job-board "new applicant" emails (phase 1). A raw .eml (pasted or uploaded on the admin screen, or
 * `php api/intake-mail.php --loc <slug> < file.eml` for a future mail hook) is taken apart: headers, the text part (or the HTML part made
 * text), quoted-printable and base64. Then name, phone, email, job and source come from the shapes job-board emails commonly use: Indeed
 * and ZipRecruiter first (Matthew, 7 Dec), then labelled lines ("Name:", "Phone:" ...) for any other board. Fields it can't find are left
 * for the manual-fix screen. Reading a real mailbox is wired later, when Surge gives access. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

function emlSplit(string $raw): array {
    $raw = str_replace("\r\n", "\n", $raw);
    $p = strpos($raw, "\n\n"); $head = $p === false ? $raw : substr($raw, 0, $p); $body = $p === false ? '' : substr($raw, $p + 2);
    $head = preg_replace("/\n[ \t]+/", ' ', $head) ?? '';
    $h = []; foreach (explode("\n", $head) as $l) if (preg_match('/^([A-Za-z-]+):\s*(.*)$/', $l, $m)) $h[strtolower($m[1])] ??= $m[2];
    return [$h, $body];
}
function emlDecodeHeader(string $s): string { return function_exists('iconv_mime_decode') ? (iconv_mime_decode($s, ICONV_MIME_DECODE_CONTINUE_ON_ERROR, 'UTF-8') ?: $s) : $s; }
function emlDecodeBody(string $body, array $h): string {
    $enc = strtolower(trim($h['content-transfer-encoding'] ?? ''));
    if ($enc === 'base64') $body = (string) base64_decode(preg_replace('/\s+/', '', $body) ?? '');
    elseif ($enc === 'quoted-printable') $body = quoted_printable_decode($body);
    if (preg_match('/charset="?([A-Za-z0-9_-]+)/i', $h['content-type'] ?? '', $m) && strtolower($m[1]) !== 'utf-8') $body = @mb_convert_encoding($body, 'UTF-8', $m[1]) ?: $body;
    return $body;
}
/* the text of the message: text/plain preferred, else text/html made plain */
function emlText(string $raw): array {
    [$h, $body] = emlSplit($raw); $parts = [];
    $walk = function (array $h, string $body) use (&$walk, &$parts) {
        $ct = strtolower($h['content-type'] ?? 'text/plain');
        if (str_starts_with($ct, 'multipart/') && preg_match('/boundary="?([^";]+)"?/i', $h['content-type'], $m)) {
            foreach (explode('--' . $m[1], $body) as $chunk) { $chunk = ltrim($chunk, "\n"); if ($chunk === '' || str_starts_with($chunk, '--')) continue; [$ph, $pb] = emlSplit($chunk); $walk($ph, $pb); }
            return;
        }
        if (str_starts_with($ct, 'text/plain')) $parts['plain'] ??= emlDecodeBody($body, $h);
        elseif (str_starts_with($ct, 'text/html')) $parts['html'] ??= emlDecodeBody($body, $h);
    };
    $walk($h, $body);
    $text = $parts['plain'] ?? '';
    if (trim($text) === '' && isset($parts['html'])) {
        $x = preg_replace(['#<(script|style)[^>]*>.*?</\1>#is', '#<br\s*/?>#i', '#</(p|div|tr|li|h\d|table)>#i', '#</t[dh]>#i'], ['', "\n", "\n", ' '], $parts['html']) ?? '';
        $text = html_entity_decode(strip_tags($x), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    }
    $text = preg_replace("/[ \t\x{00A0}]+/u", ' ', $text) ?? ''; $text = preg_replace("/\n\s*\n+/", "\n", $text) ?? '';
    return ['from' => emlDecodeHeader($h['from'] ?? ''), 'replyTo' => emlDecodeHeader($h['reply-to'] ?? ''), 'subject' => emlDecodeHeader($h['subject'] ?? ''), 'date' => $h['date'] ?? '', 'text' => trim($text)];
}
const BOARD_DOMAINS = ['indeed' => 'Indeed', 'ziprecruiter' => 'ZipRecruiter'];
function emlAddr(string $s): string { return preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', $s, $m) ? strtolower($m[0]) : ''; }
function boardOf(string $from): string { foreach (BOARD_DOMAINS as $k => $n) if (stripos($from, $k) !== false) return $n; return ''; }
function isBoardAddr(string $e): bool { return $e === '' || preg_match('/(^|[.@])(indeed|ziprecruiter)\.com$|no-?reply|donotreply|notifications?@/i', $e) === 1; }
/* name, phone, email, job and source from a job-board email */
function emlParse(string $raw, array $loc): array {
    $m = emlText($raw); $from = $m['from']; $subj = trim($m['subject']); $t = $m['text'];
    $board = boardOf($from) ?: boardOf($t);
    $f = ['name' => '', 'phone' => '', 'email' => '', 'job' => '', 'city' => '', 'zip' => '', 'source' => $board !== '' ? $board : 'Other', 'source_detail' => $board === '' ? 'Job-board email' : ''];
    /* labelled lines */
    $lab = function (string $re) use ($t): string { return preg_match('/^\s*(?:' . $re . ')\s*[:\-]\s*(.+)$/im', $t, $mm) ? trim($mm[1]) : ''; };
    $f['name'] = $lab('(?:candidate|applicant)?\s*name|full name');
    $f['phone'] = normPhone($lab('phone(?: number)?|mobile|cell'));
    $f['email'] = normEmail(emlAddr($lab('e-?mail(?: address)?')));
    $f['job'] = $lab('job(?: title)?|position|role|applied (?:to|for)');
    $where = $lab('location|city|lives in|address');
    /* the subject shapes: "New application: Job - Name", "Name applied to Job", "New candidate for Job: Name", "Job: Name has applied" */
    $pat = [
        ['/^(?:re:\s*|fwd?:\s*)*new (?:application|applicant|candidate)s?(?: for| to)?\s*[:\-–—]?\s*(?<job>.+?)\s+[-–—|]\s+(?<name>.+)$/iu', 0],
        ['/^(?:re:\s*|fwd?:\s*)*new (?:application|applicant|candidate)s? (?:for|to) (?<job>.+?)\s*[:]\s*(?<name>.+)$/iu', 0],
        ['/^(?:re:\s*|fwd?:\s*)*(?<name>[^:]+?) (?:has )?applied (?:to|for) (?:your )?(?:job |position |posting )?[“"\']?(?<job>.+?)[”"\']?(?: in [^,]+(?:, ?[A-Z]{2})?| at .+)?$/iu', 0],
        ['/^(?:re:\s*|fwd?:\s*)*(?<job>.+?)\s*[:\-–—]\s*(?<name>[^:]+?) (?:has )?applied$/iu', 0],
    ];
    foreach ($pat as [$re]) if (preg_match($re, $subj, $mm)) { if ($f['name'] === '') $f['name'] = trim($mm['name']); if ($f['job'] === '') $f['job'] = trim($mm['job'], " \"'“”"); break; }
    /* body sentences when still missing */
    if ($f['name'] === '' && preg_match('/^\s*([A-Z][A-Za-z\'-]+(?: [A-Z][A-Za-z\'-]+){1,2}) (?:has )?applied (?:to|for)/m', $t, $mm)) $f['name'] = $mm[1];
    if ($f['job'] === '' && preg_match('/applied (?:to|for) (?:your )?(?:job |position )?[“"]?([^\n“”".]+?)[”"]?(?: in | at |\.|\n)/i', $t, $mm)) $f['job'] = trim($mm[1]);
    if ($f['email'] === '') { $rt = emlAddr($m['replyTo']); if (!isBoardAddr($rt)) $f['email'] = normEmail($rt); }
    if ($f['email'] === '' && preg_match_all('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', $t, $all)) foreach ($all[0] as $e) if (!isBoardAddr(strtolower($e))) { $f['email'] = normEmail($e); break; }
    if ($f['phone'] === '' && preg_match('/(?<!\d)(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/', $t, $mm)) $f['phone'] = normPhone($mm[0]);
    if ($where !== '' && preg_match('/^(.+?),\s*[A-Z]{2}(?:\s+(\d{5}))?/', $where, $mm)) { $f['city'] = trim($mm[1]); $f['zip'] = $mm[2] ?? ''; }
    elseif ($where !== '') $f['city'] = mb_substr($where, 0, 80);
    if ($f['zip'] === '' && preg_match('/\b[A-Z]{2}\s+(\d{5})\b/', $t, $mm)) $f['zip'] = $mm[1];
    /* the job: one of the location's titles when it names one */
    foreach ((array) locSettings($loc)['jobs'] as $j) if ($j !== '' && stripos($f['job'] . ' ' . $subj, (string) $j) !== false) { $f['job'] = (string) $j; break; }
    foreach ($f as $k => $v) $f[$k] = oneLine($v, $k === 'source_detail' ? 120 : 120);
    $missing = []; if ($f['name'] === '') $missing[] = 'name'; if ($f['phone'] === '' && $f['email'] === '') $missing[] = 'phone or email';
    return ['fields' => $f, 'missing' => $missing, 'subject' => mb_substr($subj, 0, 200), 'from' => mb_substr($from, 0, 200), 'board' => $board];
}
/* one email in: a mailin row always (the raw kept in the data folder), an applicant when nothing is missing; else it waits for a fix */
function mailIntake(int $locId, string $raw, string $by, string $dupChoice = 'merge'): array {
    if (strlen($raw) > 5 * 1024 * 1024) fail('That email is too big.');
    $loc = loc($locId); $p = emlParse($raw, $loc);
    return tx(function () use ($locId, $raw, $by, $p, $dupChoice) {
        ensureDir(dataDir() . '/mail'); $fn = 'mail/' . date('Ymd-His') . '-' . bin2hex(random_bytes(4)) . '.eml';
        file_put_contents(dataDir() . '/' . $fn, $raw); @chmod(dataDir() . '/' . $fn, 0600);
        q('INSERT INTO mailin (loc_id, at, by, raw, parsed, status) VALUES (?,?,?,?,?,?)', [$locId, time(), $by, $fn, jenc($p), $p['missing'] ? 'needs fix' : 'new']);
        $mid = (int) db()->lastInsertId();
        if ($p['missing']) return ['ok' => true, 'mail' => $mid, 'result' => 'needs fix', 'parsed' => $p];
        $r = intakeSave($locId, $p['fields'] + ['rawPhone' => ''], $by, 'job-board email', $dupChoice);
        q('UPDATE mailin SET status = ?, app_id = ? WHERE id = ?', [$r['saved'] ? 'done' : 'skipped (duplicate)', $r['id'] ?? null, $mid]);
        return ['ok' => true, 'mail' => $mid, 'result' => $r['saved'] ? 'done' : 'skipped', 'parsed' => $p] + $r;
    });
}
