<?php
/* Hiring desk: the resume read (phase 1). Text from the file first: pdftotext when the server has it, else our own PDF reader (the
 * Traverse account has no pdftotext); DOCX from its word/document.xml; old DOC by pulling out its text runs. Then the contact details
 * found in the text, and the distance from the applicant's ZIP to the office's by the Census Bureau's ZIP Code Tabulation Area centres
 * (zips-co.txt, from the 2026 Gazetteer file; public domain; no outside lookup about anyone).
 *
 * The AI read (work history, skills, sales experience, city) is built behind a setting that is OFF (kv ai.on) and a key file outside
 * public_html that does not exist yet (aiKeyFile()). Both must be there for it to run; otherwise only the text is kept. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

function resumeText(string $path, string $ext): string {
    try {
        $t = match ($ext) { 'pdf' => pdfText($path), 'docx' => docxText($path), 'doc' => docText($path), default => '' };
    } catch (Throwable) { $t = ''; }
    $t = preg_replace("/[ \t\x{00A0}]+/u", ' ', $t) ?? ''; $t = preg_replace("/\n{3,}/", "\n\n", $t) ?? '';
    return mb_substr(trim($t), 0, 60000);
}
function pdfText(string $path): string {
    $bin = IS_LOCAL && getenv('HIRE_NO_PDFTOTEXT') ? '' : (is_executable('/usr/bin/pdftotext') ? '/usr/bin/pdftotext' : (is_executable('/usr/local/bin/pdftotext') ? '/usr/local/bin/pdftotext' : ''));
    if ($bin !== '' && function_exists('shell_exec')) {
        $o = @shell_exec(escapeshellarg($bin) . ' -layout -q ' . escapeshellarg($path) . ' - 2>/dev/null');
        if (is_string($o) && trim($o) !== '') return $o;
    }
    return pdfTextPhp((string) file_get_contents($path));
}
/* our own PDF text reader: every content stream (Flate or plain), its text operators (Tj, TJ, ', "), line breaks on moves; hex strings
   through the fonts' ToUnicode maps where the file has them. Good enough for resumes saved from Word or Google Docs; scans have no text. */
function pdfTextPhp(string $pdf): string {
    $streams = [];
    if (preg_match_all('/<<(.*?)>>\s*stream\r?\n/s', $pdf, $m, PREG_OFFSET_CAPTURE)) {
        foreach ($m[0] as $i => $whole) {
            $start = $whole[1] + strlen($whole[0]); $end = strpos($pdf, 'endstream', $start); if ($end === false) continue;
            $raw = rtrim(substr($pdf, $start, $end - $start), "\r\n"); $dict = $m[1][$i][0];
            if (str_contains($dict, '/FlateDecode')) { $d = @gzuncompress($raw); if ($d === false) $d = @gzinflate(substr($raw, 2)); if ($d === false) continue; $raw = $d; }
            elseif (preg_match('#/Filter\s*/#', $dict)) continue;
            if (preg_match('#/Subtype\s*/(Image|XML)|/Type\s*/(XObject|Metadata|XRef|ObjStm)#', $dict) && !str_contains($dict, '/Form')) continue;
            $streams[] = $raw;
        }
    }
    $cmap = [];
    foreach ($streams as $s) {
        if (!str_contains($s, 'begincmap')) continue;
        if (preg_match_all('/beginbfchar(.*?)endbfchar/s', $s, $bc)) foreach ($bc[1] as $blk) if (preg_match_all('/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/', $blk, $pp, PREG_SET_ORDER)) foreach ($pp as $p) $cmap[strtoupper($p[1])] = hexUtf16($p[2]);
        if (preg_match_all('/beginbfrange(.*?)endbfrange/s', $s, $br)) foreach ($br[1] as $blk) if (preg_match_all('/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/', $blk, $pp, PREG_SET_ORDER)) foreach ($pp as $p) {
            $a = hexdec($p[1]); $b = hexdec($p[2]); $u = hexdec($p[3]); $w = strlen($p[1]);
            for ($c = $a; $c <= $b && $c - $a < 512; $c++) $cmap[strtoupper(str_pad(dechex($c), $w, '0', STR_PAD_LEFT))] = mb_chr($u + $c - $a, 'UTF-8') ?: '';
        }
    }
    $out = '';
    foreach ($streams as $s) {
        if (str_contains($s, 'begincmap') || !preg_match('/\b(Tj|TJ)\b/', $s)) continue;
        $out .= pdfOps($s, $cmap) . "\n";
    }
    return $out;
}
function hexUtf16(string $h): string { $b = @hex2bin(strlen($h) % 2 ? '0' . $h : $h); if ($b === false) return ''; return strlen($b) >= 2 ? (mb_convert_encoding($b, 'UTF-8', 'UTF-16BE') ?: '') : $b; }
function pdfOps(string $s, array $cmap): string {
    $out = ''; $n = strlen($s); $i = 0; $buf = []; $lastY = null;
    $str = function (string $raw, bool $hex) use ($cmap): string {
        if ($hex) {
            $h = strtoupper(preg_replace('/\s+/', '', $raw) ?? '');
            if ($cmap) { $t = ''; $w = isset($cmap[substr($h, 0, 4)]) || strlen($h) % 4 === 0 ? 4 : 2; for ($k = 0; $k < strlen($h); $k += $w) { $c = substr($h, $k, $w); $t .= $cmap[$c] ?? ($w === 2 ? chr((int) hexdec($c)) : ''); } return $t; }
            return (string) @hex2bin(strlen($h) % 2 ? $h . '0' : $h);
        }
        $t = preg_replace_callback('/\\\\([nrtbf()\\\\]|[0-7]{1,3}|\r?\n)/', function ($m) { $c = $m[1]; $map = ['n' => "\n", 'r' => '', 't' => ' ', 'b' => '', 'f' => '', '(' => '(', ')' => ')', '\\' => '\\'];
            if (isset($map[$c])) return $map[$c]; if (ctype_digit($c)) return chr(octdec($c) & 255); return ''; }, $raw) ?? '';
        if ($cmap && preg_match('/[\x00-\x08]/', $t)) { $h = strtoupper(bin2hex($t)); $u = ''; for ($k = 0; $k < strlen($h); $k += 4) $u .= $cmap[substr($h, $k, 4)] ?? ''; return $u; }
        return mb_check_encoding($t, 'UTF-8') ? $t : (mb_convert_encoding($t, 'UTF-8', 'Windows-1252') ?: '');
    };
    $line = '';
    while ($i < $n) {
        $c = $s[$i];
        if ($c === '(') {   /* a literal string, with nested brackets */
            $d = 1; $j = $i + 1; $raw = '';
            while ($j < $n && $d > 0) { $ch = $s[$j]; if ($ch === '\\') { $raw .= $ch . ($s[$j + 1] ?? ''); $j += 2; continue; } if ($ch === '(') $d++; elseif ($ch === ')') { $d--; if ($d === 0) break; } $raw .= $ch; $j++; }
            $buf[] = ['s', $str($raw, false)]; $i = $j + 1; continue;
        }
        if ($c === '<' && ($s[$i + 1] ?? '') !== '<') { $j = strpos($s, '>', $i); if ($j === false) break; $buf[] = ['s', $str(substr($s, $i + 1, $j - $i - 1), true)]; $i = $j + 1; continue; }
        if ($c === '[' || $c === ']') { $buf[] = [$c, '']; $i++; continue; }
        if (ctype_space($c)) { $i++; continue; }
        if (preg_match('/\G-?\d*\.?\d+/', $s, $mm, 0, $i)) { $buf[] = ['n', $mm[0]]; $i += strlen($mm[0]); if (count($buf) > 64) $buf = array_slice($buf, -64); continue; }
        if (preg_match('/\G(T[jJ]|\'|"|T[dD]|T\*|Tm|ET|BT|Tf)/', $s, $mm, 0, $i)) {
            $op = $mm[1]; $i += strlen($op);
            if ($op === 'Tj' || $op === "'" || $op === '"') { if ($op !== 'Tj') { $out .= rtrim($line) . "\n"; $line = ''; } foreach (array_reverse($buf) as $b) if ($b[0] === 's') { $line .= $b[1]; break; } }
            elseif ($op === 'TJ') {
                $st = []; for ($k = count($buf) - 1; $k >= 0 && $buf[$k][0] !== '['; $k--) array_unshift($st, $buf[$k]);
                foreach ($st as $b) { if ($b[0] === 's') $line .= $b[1]; elseif ($b[0] === 'n' && (float) $b[1] < -180) $line .= ' '; }
            } elseif ($op === 'Td' || $op === 'TD' || $op === 'Tm') {
                $nums = array_values(array_filter($buf, fn($b) => $b[0] === 'n')); $y = (float) ($nums[count($nums) - 1][1] ?? 0);
                if ($op === 'Tm' ? ($lastY === null || abs($y - $lastY) > 1) : abs($y) > 0.01) { $out .= rtrim($line) . "\n"; $line = ''; } elseif ($line !== '' && !str_ends_with($line, ' ')) $line .= ' ';
                if ($op === 'Tm') $lastY = $y;
            } elseif ($op === 'T*') { $out .= rtrim($line) . "\n"; $line = ''; }
            elseif ($op === 'ET') { $out .= rtrim($line) . "\n"; $line = ''; }
            $buf = []; continue;
        }
        if (preg_match('/\G[A-Za-z*]+/', $s, $mm, 0, $i)) { $i += strlen($mm[0]); $buf = []; continue; }
        if ($c === '/' && preg_match('/\G\/[^\s\/\[\]()<>]+/', $s, $mm, 0, $i)) { $i += strlen($mm[0]); continue; }
        $i++;
    }
    return $out . $line;
}
function zipEntry(string $path, string $entry): string {
    if (class_exists('ZipArchive')) { $z = new ZipArchive(); if ($z->open($path) !== true) return ''; $s = $z->getFromName($entry); $z->close(); return $s === false ? '' : $s; }
    if (function_exists('shell_exec') && (is_executable('/usr/bin/unzip') || is_executable('/bin/unzip'))) { $o = @shell_exec('unzip -p ' . escapeshellarg($path) . ' ' . escapeshellarg($entry) . ' 2>/dev/null'); return is_string($o) ? $o : ''; }
    return '';
}
function docxText(string $path): string {
    $x = zipEntry($path, 'word/document.xml'); if ($x === '') return '';
    $x = preg_replace(['#</w:p>#', '#<w:tab/>#', '#<w:br/>#'], ["\n", ' ', "\n"], $x) ?? '';
    return html_entity_decode(strip_tags($x), ENT_QUOTES | ENT_XML1, 'UTF-8');
}
function docText(string $path): string {
    $b = (string) file_get_contents($path, false, null, 0, MAX_FILE); $out = [];
    $u = @mb_convert_encoding($b, 'UTF-8', 'UTF-16LE');
    if (is_string($u) && preg_match_all('/[\p{L}\p{N}@.,:;\'()&\/+# -]{4,}/u', $u, $m)) foreach ($m[0] as $r) if (preg_match('/[a-z]{3}/i', $r)) $out[] = trim($r);
    if (count($out) < 3 && preg_match_all('/[\x20-\x7E]{5,}/', $b, $m)) foreach ($m[0] as $r) if (preg_match('/[a-z]{3}/i', $r)) $out[] = trim($r);
    return implode("\n", array_slice($out, 0, 2000));
}

/* the contact details in a resume's text; AI fields when it is on */
function textContacts(string $t): array {
    $r = ['name' => '', 'email' => '', 'phone' => '', 'zip' => '', 'city' => ''];
    if (preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', $t, $m)) $r['email'] = normEmail($m[0]);
    if (preg_match('/(?<!\d)(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/', $t, $m)) $r['phone'] = normPhone($m[0]);
    if (preg_match('/([A-Z][A-Za-z .\'-]{1,40}),\s*(?:CO|Colorado|[A-Z]{2})\.?\s+(\d{5})(?:-\d{4})?\b/', $t, $m)) { $r['city'] = trim($m[1]); $r['zip'] = $m[2]; }
    elseif (preg_match('/\b(?:CO|Colorado)\s+(8[01]\d{3})\b/', $t, $m)) $r['zip'] = $m[1];
    foreach (preg_split('/\n/', $t) as $l) { $l = trim($l); if ($l === '') continue;
        if (preg_match('/^[A-Z][A-Za-z\'-]+(?: [A-Z]\.?)?(?: [A-Z][A-Za-z\'-]+){1,2}$/', $l) && !preg_match('/resume|curriculum|summary|experience|objective/i', $l)) { $r['name'] = $l; } break; }
    return $r;
}
function zipTable(): array {
    static $z = null; if ($z !== null) return $z; $z = [];
    foreach (file(__DIR__ . '/zips-co.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $l) if (preg_match('/^(\d{5}):(-?[\d.]+),(-?[\d.]+)/', $l, $m)) $z[$m[1]] = [(float) $m[2], (float) $m[3]];
    return $z;
}
/* miles between two ZIP centres, or null when either is not in the table */
function zipMiles(string $a, string $b): ?float {
    $t = zipTable(); if (!isset($t[$a], $t[$b])) return null;
    [$la1, $lo1] = array_map('deg2rad', $t[$a]); [$la2, $lo2] = array_map('deg2rad', $t[$b]);
    $h = sin(($la2 - $la1) / 2) ** 2 + cos($la1) * cos($la2) * sin(($lo2 - $lo1) / 2) ** 2;
    return round(3958.8 * 2 * asin(min(1, sqrt($h))), 1);
}
function aiOn(): bool { return kvGet('ai.on', false) === true && is_readable(aiKeyFile()); }
function resumeRead(string $text, array $loc, array $app = []): array {
    $r = textContacts($text) + ['ai' => false];
    $zip = ($app['zip'] ?? '') !== '' ? $app['zip'] : $r['zip']; $office = (string) locSettings($loc)['zip'];
    if ($zip !== '' && $office !== '') $r['miles'] = zipMiles($zip, $office);
    if ($text !== '' && aiOn()) { $ai = aiRead($text); if ($ai) $r = ['ai' => true, 'aiAt' => time()] + $ai + $r; }
    return $r;
}
/* the AI read (off in phase 1): one Messages API request over plain HTTP (no SDK on the shared host), JSON back by a schema */
function aiRead(string $text): ?array {
    $key = trim((string) @file_get_contents(aiKeyFile())); if ($key === '' || !function_exists('curl_init')) return null;
    $schema = ['type' => 'object', 'additionalProperties' => false, 'required' => ['work', 'skills', 'sales', 'city'], 'properties' => [
        'work' => ['type' => 'array', 'items' => ['type' => 'object', 'additionalProperties' => false, 'required' => ['role', 'company', 'years'], 'properties' => ['role' => ['type' => 'string'], 'company' => ['type' => 'string'], 'years' => ['type' => 'string']]]],
        'skills' => ['type' => 'array', 'items' => ['type' => 'string']], 'sales' => ['type' => 'boolean'], 'city' => ['type' => 'string']]];
    $req = ['model' => 'claude-opus-5-5', 'max_tokens' => 4000, 'output_config' => ['effort' => 'low', 'format' => ['type' => 'json_schema', 'schema' => $schema]],
        'system' => 'You read a job applicant\'s resume text and list only what it states: each job (role, company, years as written), skills, whether any job was sales or customer-facing, and the city they live in if stated (else empty). Do not guess or add anything not in the text.',
        'messages' => [['role' => 'user', 'content' => mb_substr($text, 0, 30000)]]];
    $url = IS_LOCAL && getenv('HIRE_AI_URL') ? (string) getenv('HIRE_AI_URL') : 'https://api.anthropic.com/v1/messages';
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 60, CURLOPT_POSTFIELDS => jenc($req),
        CURLOPT_HTTPHEADER => ['content-type: application/json', 'anthropic-version: 2023-06-01', 'x-api-key: ' . $key]]);
    $res = curl_exec($ch); $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    if (!is_string($res) || $code !== 200) return null;
    $j = json_decode($res, true); if (($j['stop_reason'] ?? '') === 'refusal') return null;
    foreach ((array) ($j['content'] ?? []) as $b) if (($b['type'] ?? '') === 'text') { $o = json_decode((string) $b['text'], true); if (is_array($o)) return ['work' => (array) ($o['work'] ?? []), 'skills' => (array) ($o['skills'] ?? []), 'sales' => !empty($o['sales']), 'aiCity' => (string) ($o['city'] ?? '')]; }
    return null;
}
