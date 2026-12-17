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
        $t = match ($ext) { 'pdf' => pdfText($path), 'docx' => docxText($path), 'doc' => docText($path), 'txt' => txtText($path), 'rtf' => rtfText($path), default => '' };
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

/* plain text (9 Dec 2026, resume batches): UTF-8, else read as Windows-1252 */
function txtText(string $path): string {
    $s = (string) @file_get_contents($path, false, null, 0, 2 * 1024 * 1024);
    if (str_starts_with($s, "\xEF\xBB\xBF")) $s = substr($s, 3);
    if (!mb_check_encoding($s, 'UTF-8')) $s = (string) mb_convert_encoding($s, 'UTF-8', 'Windows-1252');
    return str_replace(["\r\n", "\r"], "\n", $s);
}
/* RTF (9 Dec 2026): our own small reader. Groups that hold no text (fonts, colours, styles, pictures, {\* …}) are skipped; \par and
   \line are line breaks; \'hh is a Windows-1252 byte; \uN a Unicode character (and the fallback after it is dropped). */
function rtfText(string $path): string {
    $s = (string) @file_get_contents($path, false, null, 0, 6 * 1024 * 1024); $n = strlen($s); $out = ''; $stack = []; $skip = false; $uc = 1; $drop = 0;
    $dest = ['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'header', 'footer', 'headerl', 'headerr', 'headerf', 'footerl', 'footerr', 'footerf', 'object', 'datastore',
        'themedata', 'colorschememapping', 'latentstyles', 'listtable', 'listoverridetable', 'rsidtbl', 'generator', 'xmlnstbl', 'fldinst', 'bkmkstart', 'bkmkend'];
    for ($i = 0; $i < $n; $i++) {
        $c = $s[$i];
        if ($c === '{') { $stack[] = $skip; continue; }
        if ($c === '}') { $skip = $stack ? array_pop($stack) : false; continue; }
        if ($c === '\\') {
            $nx = $s[$i + 1] ?? '';
            if ($nx === '\\' || $nx === '{' || $nx === '}') { $i++; if ($drop > 0) { $drop--; continue; } if (!$skip) $out .= $nx; continue; }
            if ($nx === '*') { $skip = true; $i++; continue; }
            if ($nx === "'") { $hex = substr($s, $i + 2, 2); $i += 3; if ($drop > 0) { $drop--; continue; } if (!$skip && ctype_xdigit($hex)) $out .= (string) mb_convert_encoding(chr((int) hexdec($hex)), 'UTF-8', 'Windows-1252'); continue; }
            if ($nx === '~') { $i++; if (!$skip) $out .= ' '; continue; }
            if ($nx === "\n" || $nx === "\r") { $i++; if (!$skip) $out .= "\n"; continue; }
            if (preg_match('/\G\\\\([a-zA-Z]{1,32})(-?\d{1,10})? ?/', $s, $m, 0, $i)) {
                $w = $m[1]; $arg = $m[2] ?? ''; $i += strlen($m[0]) - 1;
                if (in_array($w, $dest, true)) $skip = true;
                elseif (in_array($w, ['par', 'line', 'row', 'sect', 'page'], true)) { if (!$skip) $out .= "\n"; }
                elseif ($w === 'tab' || $w === 'cell') { if (!$skip) $out .= "\t"; }
                elseif ($w === 'uc') $uc = max(0, (int) $arg);
                elseif ($w === 'u') { $cp = (int) $arg; if ($cp < 0) $cp += 65536; if (!$skip && $cp > 0) $out .= mb_chr($cp, 'UTF-8') ?: ''; $drop = $uc; }
                continue;
            }
            $i++; continue;
        }
        if ($c === "\r" || $c === "\n") continue;
        if ($drop > 0) { $drop--; continue; }
        if (!$skip) $out .= $c;
    }
    return mb_check_encoding($out, 'UTF-8') ? $out : (string) mb_convert_encoding($out, 'UTF-8', 'Windows-1252');
}

/* resume batches (9 Dec 2026; Cai): first name, last name, email and phone from a resume's text by plain rules, no AI (Cai, 7 Dec).
   The name: a "Name:" line, else the first of the top lines that reads as two to four capitalised words (all capitals become Title
   Case; a middle initial is dropped; de, la, van … stay with the last name), else the file's name ("Jordan_Lee_Resume.pdf"). The phone:
   one marked phone, cell or mobile first, else the first number in the text. The email: the first address in the text. */
const NAME_NOT = ['resume', 'résumé', 'curriculum', 'vitae', 'cv', 'objective', 'summary', 'profile', 'experience', 'education', 'skills', 'contact', 'phone',
    'email', 'e-mail', 'address', 'references', 'professional', 'career', 'work', 'history', 'page', 'sales', 'manager', 'representative', 'associate', 'street',
    'avenue', 'road', 'drive', 'suite', 'apt', 'lane', 'court', 'boulevard', 'colorado', 'denver', 'englewood', 'aurora', 'littleton', 'the', 'and', 'of', 'for',
    'to', 'with', 'my', 'in', 'at', 'qualifications', 'employment', 'certifications', 'languages', 'about', 'me', 'cover', 'letter', 'dear', 'hiring', 'team', 'inc', 'llc'];
const NAME_PARTICLES = ['de', 'la', 'del', 'da', 'di', 'van', 'von', 'der', 'le', 'du', 'dos', 'das', 'st.', 'st'];
function nameWords(string $s): ?array {
    $s = trim((string) preg_replace('/\s+/u', ' ', $s), " \t-–—:"); if ($s === '' || mb_strlen($s) > 40 || preg_match('/[@\d\/:#&()+]/', $s)) return null;
    $w = explode(' ', $s); if (count($w) < 2 || count($w) > 4) return null;
    $parts = [];
    foreach ($w as $i => $x) {
        $x = rtrim($x, ','); $lx = mb_strtolower(rtrim($x, '.'));
        if (in_array($lx, NAME_NOT, true)) return null;
        if ($i > 0 && $i < count($w) - 1 && in_array($lx, NAME_PARTICLES, true)) { $parts[] = $lx; continue; }
        if (!preg_match("/^\p{Lu}[\p{L}'’.-]*$/u", $x)) return null;
        if (mb_strlen($x) >= 2 && mb_strtoupper($x) === $x && preg_match('/\p{Lu}{2}/u', $x)) $x = mb_convert_case(mb_strtolower($x), MB_CASE_TITLE);
        $parts[] = $x;
    }
    $first = $parts[0]; if (preg_match("/^\p{Lu}\.?$/u", $first)) return null;
    $rest = array_slice($parts, 1); $k = count($rest) - 1;
    for ($j = 0; $j < $k; $j++) if (in_array($rest[$j], NAME_PARTICLES, true)) return [$first, implode(' ', array_slice($rest, $j))];
    $last = $rest[$k]; if (preg_match("/^\p{Lu}\.?$/u", $last)) return null;
    return [$first, $last];
}
function nameFromText(string $t): ?array {
    $lines = array_slice(array_values(array_filter(array_map('trim', preg_split('/\R/u', $t) ?: []), fn($l) => $l !== '')), 0, 15);
    foreach ($lines as $l) if (preg_match('/^(?:full\s+)?name\s*[:\-–]\s*(.+)$/iu', $l, $m) && ($n = nameWords(preg_split('/\s*[|•·,;\t]\s*/u', $m[1])[0] ?? ''))) return $n;
    foreach ($lines as $l) {
        $seg = trim((string) (preg_split('/\s*[|•·;\t]\s*|\s{3,}/u', $l)[0] ?? ''));
        if (preg_match('/^([^,]+),\s*([^,]+)$/u', $seg, $m) && ($n = nameWords($m[2] . ' ' . $m[1]))) return $n;   /* "Last, First" */
        if (!str_contains($seg, ',') && ($n = nameWords($seg))) return $n;
    }
    return null;
}
function nameFromFile(string $file): ?array {
    $b = pathinfo($file, PATHINFO_FILENAME);
    $b = (string) preg_replace('/([a-z])([A-Z])/', '$1 $2', $b); $b = (string) preg_replace('/[_\-.+,()\[\]]+/', ' ', $b);
    $b = (string) preg_replace('/\b(resume|résumé|cv|curriculum|vitae|final|updated|update|new|copy|draft|doc|pdf|\d+)\b/iu', ' ', $b);
    $b = trim((string) preg_replace('/\s+/', ' ', $b)); if ($b === '') return null;
    return nameWords(implode(' ', array_map(fn($x) => mb_convert_case($x, MB_CASE_TITLE), explode(' ', $b))));
}
function resumeFields(string $t, string $file = ''): array {
    $c = $t !== '' ? textContacts($t) : ['email' => '', 'phone' => '', 'zip' => '', 'city' => ''];
    if ($t !== '' && preg_match('/\b(?:cell|mobile|phone|tel|ph|c|m)\b\.?\s*(?:phone|number|#)?\s*[:#\-–]?\s*((?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})(?!\d)/i', $t, $m)) { $p = normPhone($m[1]); if ($p !== '') $c['phone'] = $p; }
    $n = ($t !== '' ? nameFromText($t) : null) ?? ($file !== '' ? nameFromFile($file) : null) ?? ['', ''];
    return ['first' => $n[0], 'last' => $n[1], 'email' => $c['email'], 'phone' => $c['phone'], 'city' => $c['city'], 'zip' => $c['zip']];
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
/* 17 Dec 2026: never in Blank or ADA export (a resume there would otherwise leave the server for the read) */
function aiOn(): bool { return !in_array(storeName(), ['blank', 'ada'], true) && kvGet('ai.on', false) === true && is_readable(aiKeyFile()); }
function resumeRead(string $text, array $loc, array $app = []): array {
    $r = textContacts($text) + ['ai' => false];
    $zip = ($app['zip'] ?? '') !== '' ? $app['zip'] : $r['zip']; $office = (string) locSettings($loc)['zip'];
    if ($zip !== '' && $office !== '') $r['miles'] = zipMiles($zip, $office);
    if ($text !== '' && aiOn()) { $ai = aiRead($text); if ($ai) $r = ['ai' => true, 'aiAt' => time()] + $ai + $r; }
    return $r;
}
/* the AI read (off in phase 1): one Messages API request over plain HTTP (no SDK on the shared host), JSON back by a schema */
function aiRead(string $text): ?array {
    if (in_array(storeName(), ['blank', 'ada'], true)) return null;   /* 17 Dec 2026: the only outside call, never from Blank or ADA export */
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
