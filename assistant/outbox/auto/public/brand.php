<?php
declare(strict_types=1);
/* Outbox automations: the brand redraft (14 Dec 2026). Matthew: "when cammie finishes her interview the post calendar should populate customize
 * to her answers and brand vision and board but so should the design studio ... And what id like to happen is all the updated version of the
 * email html I want it to also redo those updated versions based on her answers like the others do."
 *
 * When Peak's brand guide exists (the Peak Posts interview writes post-calendar-peak-data/brand/brand-guide.md and brand-kit.json at Finish,
 * beside public_html, private), every email of Peak's automations gets ONE new version redrafted to it: the current version (the "new" side of
 * the side-by-side) goes to J.A.R.V.I.S. (assistant-private/email-brand.php: one Claude Sonnet call an email, on the J.A.R.V.I.S. key) with the
 * guide, and the answer is kept only if it passes the checks here: the same links, the same pictures (real photos only, never AI), every merge
 * field and [bracket] kept, no merge field and no number that was not there before, the HTML cleaned by the same sanitizer as a pasted design.
 * One second try with the problems named; still wrong: that email is left as it was and listed. The footer (address, unsubscribe) is never the
 * model's: Outbox adds it at send time, outside the card, as for every email.
 *
 * Each redraft is a new version (by "J.A.R.V.I.S. (brand guide)", note "redrafted to your brand guide", brand = the guide's sha): the version
 * before stays, shown on the left of the side by side and put back with Restore. An automation that was Approved or waiting goes back to
 * "Awaiting approval" (or Shadow when something still blocks approving), with a note on that email's thread. Nothing sends: this file has no
 * send, and approving still never turns sending on.
 *
 * Runs once per guide: brand-run.json in the workspace's folder keeps the guide's sha and what was done. A run picks up where one stopped (an
 * email already redrafted to this guide is skipped); an email that failed twice for this guide is not tried again unless forced. One run at a
 * time (brand-run.lock). Started by the cloud computer's peak-golive-watch.sh when the guide is new (php cli.php brand peak run), or by
 * Matthew's "Rebuild from the brand guide" in Settings (his own login only: --force, every email again). */
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const OA_BRAND_WS = ['peak' => 'post-calendar-peak-data/brand'];   /* the workspaces with a brand guide, and where it is (beside public_html) */
const OA_BRAND_BY = 'J.A.R.V.I.S. (brand guide)';
const OA_BRAND_NOTE = 'redrafted to your brand guide';
const OA_BRAND_TRIES = 2;   /* model answers an email may fail (per guide) before a plain run stops trying it */

function oaBrandDir(string $ws): string {
    if (!isset(OA_BRAND_WS[$ws])) return '';
    $e = obTestOk() ? (string) getenv('OA_BRAND_DIR') : ''; return $e !== '' ? $e : obRoot() . '/' . OA_BRAND_WS[$ws];
}
/** the finished guide: md, kit, sha (the kit's, else the md's), at, by; null when there is none */
function oaBrandGuide(string $ws): ?array {
    $d = oaBrandDir($ws); if ($d === '' || !is_file($d . '/brand-guide.md')) return null;
    $md = trim((string) @file_get_contents($d . '/brand-guide.md')); if ($md === '') return null;
    $k = json_decode((string) @file_get_contents($d . '/brand-kit.json'), true); $k = is_array($k) ? $k : [];
    $sha = preg_match('/^[0-9a-f]{16}$/', (string) ($k['sha'] ?? '')) ? (string) $k['sha'] : substr(sha1($md), 0, 16);
    return ['md' => $md, 'kit' => $k, 'sha' => $sha, 'at' => (int) ($k['at'] ?? filemtime($d . '/brand-guide.md')), 'by' => (string) ($k['by'] ?? '')];
}
function oaBrandTool(): string { $e = obTestOk() ? (string) getenv('OA_BRAND_TOOL') : ''; return $e !== '' ? $e : obRoot() . '/assistant-private/email-brand.php'; }
function oaBrandPhp(): string { return in_array(PHP_SAPI, ['cli', 'cli-server'], true) && PHP_BINARY !== '' ? PHP_BINARY : (is_file('/usr/local/bin/php') ? '/usr/local/bin/php' : 'php'); }
function oaBrandRunRead(string $ws): array { $r = oaJ('ws/' . $ws . '/brand-run.json', []); return is_array($r) ? $r : []; }
function oaBrandLockPath(string $ws): string { return oaData() . '/ws/' . $ws . '/brand-run.lock'; }
/** is a run going now (its lock held)? */
function oaBrandRunning(string $ws): bool {
    $h = @fopen(oaBrandLockPath($ws), 'c'); if (!$h) return false;
    $free = flock($h, LOCK_EX | LOCK_NB); if ($free) flock($h, LOCK_UN); fclose($h); return !$free;
}
/** the emails a redraft covers: [automation index, step index] for every email (texts never) */
function oaBrandTargets(array $A): array { $o = []; foreach ($A as $i => $a) foreach ((array) $a['steps'] as $k => $s) if (($s['ch'] ?? 'email') !== 'sms' && !empty($s['versions'])) $o[] = [$i, $k]; return $o; }
/** what Settings and the cloud computer see: the guide, the run, how many emails are on this guide's redraft */
function oaBrandStatus(string $ws): array {
    $G = oaBrandGuide($ws); $R = oaBrandRunRead($ws); $A = array_map('oaAutoDefaults', oaAutos($ws)); $T = oaBrandTargets($A); $on = 0;
    if ($G) foreach ($T as [$i, $k]) if ((string) (oaStepCur($A[$i]['steps'][$k])['brand'] ?? '') === $G['sha']) $on++;
    $same = $G && ($R['sha'] ?? '') === $G['sha'];
    return ['guide' => $G ? ['sha' => $G['sha'], 'at' => $G['at'], 'by' => $G['by']] : null, 'emails' => count($T), 'redrafted' => $on, 'running' => oaBrandRunning($ws),
        'run' => $R ? ['sha' => (string) ($R['sha'] ?? ''), 'started' => (int) ($R['started'] ?? 0), 'ended' => (int) ($R['ended'] ?? 0), 'by' => (string) ($R['by'] ?? ''), 'force' => !empty($R['force']),
            'done' => count((array) ($R['done'] ?? [])), 'failed' => array_values((array) ($R['failed'] ?? [])), 'skipped' => array_values((array) ($R['skipped'] ?? [])), 'usd' => round((float) ($R['usd'] ?? 0), 2), 'notified' => (int) ($R['notified'] ?? 0)] : null,
        /* pending: a guide no run has finished yet (a new guide, or a run that stopped part way) */
        'pending' => $G !== null && !($same && !empty($R['ended']))];
}

/* ---- the checks an answer must pass before it is kept ---- */
function oaBrandAttrs(string $h, string $attr): array {
    preg_match_all('/\b' . $attr . '\s*=\s*("([^"]*)"|\'([^\']*)\')/i', $h, $m, PREG_SET_ORDER); $o = [];
    foreach ($m as $x) $o[] = trim(html_entity_decode(($x[2] ?? '') !== '' ? $x[2] : ($x[3] ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    return array_values(array_unique(array_filter($o, 'strlen')));
}
function oaBrandVisible(string $h): string { return html_entity_decode(strip_tags((string) preg_replace('#<(br|/p|/td|/tr|/h\d|/li|/div)\b[^>]*>#i', "\n$0", $h)), ENT_QUOTES | ENT_HTML5, 'UTF-8'); }
function oaBrandMerge(string $s): array { preg_match_all('/\{([a-z_]+)\}/', $s, $m); return array_values(array_unique($m[1])); }
function oaBrandBrackets(string $s): array { preg_match_all('/\[[^\]\n]{1,200}\]/u', $s, $m); return array_values(array_unique($m[0])); }
function oaBrandNumbers(string $s): array { preg_match_all('/\d+(?:[.,:]\d+)*/', $s, $m); return array_values(array_unique(array_map(fn($n) => rtrim(str_replace(',', '', $n), '.:'), $m[0]))); }
/** what is wrong with a redraft ($new: subject, pre, html (already cleaned), text) against the email it came from; [] = keep it */
function oaBrandCheck(array $old, array $new): array {
    $p = []; $oh = (string) $old['html']; $nh = (string) $new['html'];
    if (trim($nh) === '') return ['the HTML was empty'];
    if (trim((string) $new['subject']) === '') $p[] = 'the subject was empty';
    if (mb_strlen((string) $new['subject']) > 150) $p[] = 'the subject is too long';
    foreach (['href' => 'link', 'src' => 'picture'] as $at => $what) {
        $a = oaBrandAttrs($oh, $at); $b = oaBrandAttrs($nh, $at);
        foreach (array_diff($a, $b) as $x) $p[] = 'a ' . $what . ' went missing: ' . mb_substr($x, 0, 120);
        foreach (array_diff($b, $a) as $x) $p[] = 'a ' . $what . ' was added that the email did not have: ' . mb_substr($x, 0, 120);
    }
    $oAll = $old['subject'] . "\n" . $old['pre'] . "\n" . $oh . "\n" . $old['text']; $nAll = $new['subject'] . "\n" . $new['pre'] . "\n" . $nh . "\n" . $new['text'];
    foreach (array_diff(oaBrandMerge($oh), oaBrandMerge($nh)) as $x) $p[] = 'the merge field {' . $x . '} went missing from the HTML';
    foreach (array_diff(oaBrandMerge($nAll), oaBrandMerge($oAll)) as $x) $p[] = 'a merge field was added: {' . $x . '}';
    $oVis = $old['subject'] . "\n" . $old['pre'] . "\n" . oaBrandVisible($oh) . "\n" . $old['text']; $nVis = $new['subject'] . "\n" . $new['pre'] . "\n" . oaBrandVisible($nh) . "\n" . $new['text'];
    foreach (array_diff(oaBrandBrackets(oaBrandVisible($oh)), oaBrandBrackets(oaBrandVisible($nh))) as $x) $p[] = 'the gap ' . $x . ' went missing (keep it exactly)';
    $known = oaBrandNumbers($oVis . "\n" . implode("\n", oaBrandAttrs($oh, 'href')));
    foreach (array_diff(oaBrandNumbers($nVis), $known) as $x) $p[] = 'a number that is not in the email: ' . $x . ' (never add a price, date, time or number)';
    return array_values(array_unique($p));
}

/** one model answer for one email (the tool on stdin/stdout); ['ok' => false, 'error'] when it fails */
function oaBrandAsk(array $req): array {
    $tool = oaBrandTool(); if (!is_file($tool)) return ['ok' => false, 'error' => 'the redraft tool is not on this server'];
    $pr = @proc_open([oaBrandPhp(), $tool], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes); if (!is_resource($pr)) return ['ok' => false, 'error' => 'the redraft tool did not start'];
    fwrite($pipes[0], (string) json_encode($req, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)); fclose($pipes[0]);
    $out = (string) stream_get_contents($pipes[1]); fclose($pipes[1]); stream_get_contents($pipes[2]); fclose($pipes[2]); proc_close($pr);
    $j = json_decode(trim((string) strrchr("\n" . trim($out), "\n")), true);
    return is_array($j) ? $j : ['ok' => false, 'error' => 'the redraft tool gave no answer'];
}
function oaBrandWhen(array $s): string {
    $w = (array) ($s['when'] ?? []); $d = (int) ($w['days'] ?? 0); $rel = ($w['rel'] ?? 'after') === 'before' ? 'before' : 'after';
    return ($d ? $d . ' day' . ($d === 1 ? '' : 's') . ' ' . $rel : ($rel === 'before' ? 'before' : 'at')) . ' the trigger';
}

/**
 * The redraft. $o: force (every email again, a new run), only ("automation id" or "id:email no."), max (emails this call), by (who started it).
 * Returns the run's summary, or ['error' => ...]. Logs each email in the workspace log; the run file is written after every email.
 */
function oaBrandRun(string $ws, array $o = []): array {
    $W = oaWs($ws); if (!$W) return ['error' => 'no such workspace'];
    $G = oaBrandGuide($ws); if (!$G) return ['error' => 'no finished brand guide for ' . $ws];
    $lk = @fopen(oaBrandLockPath($ws), 'c'); if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) return ['error' => 'a redraft is already running'];
    try {
        $force = !empty($o['force']); $by = (string) ($o['by'] ?? 'command line'); $max = max(0, (int) ($o['max'] ?? 0));
        $R = oaBrandRunRead($ws);
        $wasEnded = 0;
        if (($R['sha'] ?? '') !== $G['sha'] || ($force && empty($o['only'])))
            $R = ['sha' => $G['sha'], 'started' => obNow(), 'ended' => 0, 'by' => $by, 'force' => $force, 'done' => [], 'failed' => [], 'skipped' => [], 'tries' => [], 'usd' => 0.0, 'notified' => 0];
        else { $wasEnded = (int) ($R['ended'] ?? 0); $R['ended'] = 0; foreach (['done', 'failed', 'skipped', 'tries'] as $f) $R[$f] = (array) ($R[$f] ?? []); }
        $saveRun = function () use (&$R, $ws) { oaW('ws/' . $ws . '/brand-run.json', $R); };
        $saveRun();
        $A = array_map('oaAutoDefaults', oaAutos($ws)); $n = 0;
        foreach (oaBrandTargets($A) as [$i, $k]) {
            $a = $A[$i]; $st = $a['steps'][$k]; $key = $a['id'] . ':' . ($k + 1); $lab = $a['name'] . ': ' . $st['label'];
            if (!empty($o['only']) && $o['only'] !== $a['id'] && $o['only'] !== $key) continue;
            $cur = oaStepCur($st);
            if (!$force && (string) ($cur['brand'] ?? '') === $G['sha']) continue;   /* already on this guide (--force: every email again) */
            if (!$force && (int) ($R['tries'][$key] ?? 0) >= OA_BRAND_TRIES) continue;   /* failed twice for this guide: Matthew's Rebuild tries again */
            unset($R['failed'][$key], $R['skipped'][$key]);
            if (($a['state'] ?? '') === 'Live') { $R['skipped'][$key] = ['email' => $lab, 'why' => 'the automation is Live']; $saveRun(); continue; }
            $blocks = (array) ($cur['blocks'] ?? []);
            if (($cur['design'] ?? '') !== 'full' || count($blocks) !== 1 || ($blocks[0]['t'] ?? '') !== 'html') { $R['skipped'][$key] = ['email' => $lab, 'why' => 'not one full-design HTML email (left as it is)']; $saveRun(); continue; }
            if ($max && $n >= $max) break;
            $n++;
            $old = ['subject' => (string) $cur['subject'], 'pre' => (string) $cur['pre'], 'html' => (string) $blocks[0]['html'], 'text' => (string) ($cur['text'] ?? '')];
            $req = ['guide' => $G['md'], 'kit' => $G['kit'], 'email' => ['automation' => (string) $a['name'], 'desc' => (string) ($a['desc'] ?? ''), 'purpose' => (string) ($a['purpose'] ?? ''), 'kind' => (string) ($a['kind'] ?? ''),
                'label' => (string) $st['label'], 'when' => oaBrandWhen($st)] + $old];
            $got = null; $probs = []; $usd = 0.0;
            for ($try = 0; $try < 2; $try++) {
                $r = oaBrandAsk($req + ($probs ? ['problems' => $probs] : [])); $usd += (float) ($r['usd'] ?? 0);
                if (empty($r['ok'])) { $probs = ['the model gave no usable answer: ' . (string) ($r['error'] ?? '?')]; break; }
                $blk = oaCleanBlock(['t' => 'html', 'html' => oaDesignCard((string) $r['html'])], true);
                if (!is_array($blk)) { $probs = ['the HTML could not be used: ' . (string) ($blk ?? 'not HTML')]; continue; }
                $new = ['subject' => mb_substr(trim((string) $r['subject']), 0, 300), 'pre' => mb_substr(trim((string) $r['pre']), 0, 300), 'html' => (string) $blk['html'], 'text' => mb_substr(trim(str_replace("\r", '', (string) $r['text'])), 0, 20000)];
                $probs = oaBrandCheck($old, $new);
                if (!$probs) { $got = [$blk, $new, oaBrandSummary((string) ($r['summary'] ?? ''))]; break; }
            }
            $R['usd'] = round((float) $R['usd'] + $usd, 6);
            if (!$got) {
                $R['tries'][$key] = (int) ($R['tries'][$key] ?? 0) + 1; $R['failed'][$key] = ['email' => $lab, 'why' => implode('; ', array_slice($probs, 0, 3))];
                oaLog($ws, ['by' => OA_BRAND_BY, 'what' => 'brand redraft not kept for "' . $lab . '" (left as it was): ' . mb_substr(implode('; ', $probs), 0, 300), 'a' => $a['id']]);
                $saveRun(); continue;
            }
            [$blk, $new, $sum] = $got;
            /* saved against the file as it is now: if someone changed this email while the model worked, theirs stands */
            $A = array_map('oaAutoDefaults', oaAutos($ws)); $i2 = oaAutoFind($A, $a['id']);
            if ($i2 === null || !isset($A[$i2]['steps'][$k]) || (int) oaStepCur($A[$i2]['steps'][$k])['v'] !== (int) $cur['v']) { $R['skipped'][$key] = ['email' => $lab, 'why' => 'it changed while I worked, so it was left as it is now']; $saveRun(); continue; }
            $s2 = &$A[$i2]['steps'][$k];
            $v = ['v' => (int) $cur['v'] + 1, 'at' => obNow(), 'by' => OA_BRAND_BY, 'subject' => $new['subject'] !== '' ? $new['subject'] : $old['subject'], 'pre' => $new['pre'] !== '' ? $new['pre'] : $old['pre'],
                'blocks' => [$blk], 'design' => 'full', 'logo' => !empty($cur['logo']), 'text' => $new['text'], 'note' => OA_BRAND_NOTE, 'brand' => $G['sha'], 'from' => (int) $cur['v']];
            $s2['versions'][] = $v; unset($s2);
            $x = &$A[$i2]; $was = (string) $x['state']; $what = 'redrafted "' . $st['label'] . '" to the brand guide (version ' . $v['v'] . '; version ' . $cur['v'] . ' kept)';
            if (in_array($was, ['Awaiting approval', 'Approved'], true)) {
                $bl = oaBlockers($W, $x, false);   /* 14 Dec 2026: blanks left wait for approval too (filled on the side by side) */
                if ($bl) { $x['state'] = 'Shadow'; $x['sentForApproval'] = null; $what .= ': back to Shadow, it needs approving again (' . $bl[0] . ')'; }
                else { $x['state'] = 'Awaiting approval'; $x['sentForApproval'] = ['at' => obNow(), 'by' => OA_BRAND_BY]; $what .= ': back to waiting for approval' . ($was === 'Approved' ? ' (it was approved by ' . (string) ($x['approved']['by'] ?? '') . ')' : ''); }
            }
            $x['hist'][] = ['at' => obNow(), 'by' => OA_BRAND_BY, 'what' => $what, 'ap' => false]; $x['updated'] = obNow();
            $x['thread'][] = ['at' => obNow(), 'by' => OA_BRAND_BY, 'text' => 'Redrafted to your brand guide' . ($sum !== '' ? ': ' . $sum : '.') . ' The version before (version ' . $cur['v'] . ') is kept: compare them side by side, and put it back with Restore if you prefer it.'
                . ($was === 'Approved' ? ' You had approved this automation, so it is waiting for your approval again.' : ''), 's' => $k, 'step' => (string) $st['label']];
            unset($x);
            if (!oaAutosSave($ws, $A)) { $R['failed'][$key] = ['email' => $lab, 'why' => 'could not save']; $saveRun(); continue; }
            oaLog($ws, ['by' => OA_BRAND_BY, 'what' => 'words saved (redrafted to the brand guide)', 'a' => $a['id'], 'v' => $v['v']]);
            $R['done'][$key] = ['email' => $lab, 'v' => $v['v'], 'from' => (int) $cur['v'], 'was' => $was, 'at' => obNow()]; $saveRun();
        }
        $left = 0; $A = array_map('oaAutoDefaults', oaAutos($ws));
        foreach (oaBrandTargets($A) as [$i, $k]) { $key = $A[$i]['id'] . ':' . ($k + 1); $c = oaStepCur($A[$i]['steps'][$k]);
            if ((string) ($c['brand'] ?? '') !== $G['sha'] && !isset($R['skipped'][$key]) && (int) ($R['tries'][$key] ?? 0) < OA_BRAND_TRIES && ($c['design'] ?? '') === 'full') $left++; }
        $R['ended'] = !empty($o['only']) && $wasEnded ? $wasEnded : (!$left && (empty($o['only']) || $wasEnded) ? obNow() : 0);
        $saveRun();
        oaLog($ws, ['by' => OA_BRAND_BY, 'what' => 'brand redraft ' . ($R['ended'] ? 'finished' : 'stopped part way') . ': ' . count($R['done']) . ' redrafted, ' . count($R['failed']) . ' not kept, ' . count($R['skipped']) . ' left as they were ($' . number_format((float) $R['usd'], 2) . ')']);
        return ['sha' => $G['sha'], 'done' => count($R['done']), 'failed' => $R['failed'], 'skipped' => $R['skipped'], 'usd' => round((float) $R['usd'], 2), 'ended' => (int) $R['ended'], 'left' => $left];
    } finally { flock($lk, LOCK_UN); fclose($lk); }
}
function oaBrandSummary(string $s): string { $s = trim((string) preg_replace('/\s+/', ' ', $s)); return mb_substr(rtrim($s, '.'), 0, 180) . ($s !== '' ? '.' : ''); }
/** start a run detached from this request (Settings' Rebuild): it keeps going when the page closes; the lock keeps it to one */
function oaBrandKick(string $ws, bool $force, string $by): bool {
    if (!isset(OA_BRAND_WS[$ws]) || !oaSafeId($ws)) return false;
    $w = escapeshellarg(oaBrandPhp()) . ' ' . escapeshellarg(__DIR__ . '/cli.php') . ' brand ' . escapeshellarg($ws) . ' run' . ($force ? ' --force' : '') . ' --by ' . escapeshellarg(mb_substr($by, 0, 60));
    $cmd = 'if command -v setsid >/dev/null 2>&1; then setsid nohup ' . $w . ' >/dev/null 2>&1 </dev/null & else nohup ' . $w . ' >/dev/null 2>&1 </dev/null & fi';
    $p = @proc_open(['/bin/sh', '-c', $cmd], [0 => ['file', '/dev/null', 'r'], 1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
    if (!is_resource($p)) return false; proc_close($p); return true;
}
