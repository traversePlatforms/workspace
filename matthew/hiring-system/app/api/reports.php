<?php
/* Hiring desk: the reports (phase 1). Per location (or all of a person's), a date range (from/to, YYYY-MM-DD, the location's time zone),
 * by day or week. Each returns cols + rows, and downloads as CSV (csv=1).
 *   show       booked vs showed vs no-show per round, per day or week (by the interview's time)
 *   source     applications, processed, booked, showed, brought on board per source and ad, conversion at each step; the typed-in monthly
 *              spend per source gives cost per application, per show and per hire
 *   activity   per caller: calls, connected, left messages, booked, and their bookings' show rate
 *   bookedby   who first booked each person, and how those went
 *   retention  hires by month, still active after 7, 30 and 90 days (counted once that many days have passed)
 * Additions of 7 Dec 2026: Activity and Booked by gain "Vetted" (people they vetted, processed in the range) and "Interviews run" (showed
 * interviews in the range they are the "done by" of); Source gains a "Reactivation" row; Retention gains Roles and Brought on by.
 * Interviews the applicant booked from their own link are booked by "Applicant (self-booked)". */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

function pct(int $a, int $b): string { return $b > 0 ? round(100 * $a / $b) . '%' : ''; }
function report(array $ids, string $kind, array $b): array {
    $tz = tzOf(loc($ids[0])); $in = inList($ids);
    $day = fn(string $d, string $def) => preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) ? $d : $def;
    $toD = $day((string) ($b['to'] ?? ''), (new DateTimeImmutable('now', $tz))->format('Y-m-d'));
    $fromD = $day((string) ($b['from'] ?? ''), (new DateTimeImmutable($toD, $tz))->modify('-29 days')->format('Y-m-d'));
    $from = (new DateTimeImmutable($fromD, $tz))->getTimestamp(); $to = (new DateTimeImmutable($toD, $tz))->modify('+1 day')->getTimestamp();
    $week = ($b['by'] ?? 'day') === 'week';
    $bucket = function (int $t) use ($tz, $week): string { $d = (new DateTimeImmutable('@' . $t))->setTimezone($tz); if ($week) $d = $d->modify('-' . ((int) $d->format('N') - 1) . ' days'); return $d->format('Y-m-d'); };
    $meta = ['kind' => $kind, 'from' => $fromD, 'to' => $toD, 'by' => $week ? 'week' : 'day'];
    if ($kind === 'show') {
        $rows = [];
        foreach (all("SELECT i.start, i.status, r.name AS rn, r.pos FROM interviews i JOIN rounds r ON r.id = i.round_id WHERE i.loc_id IN ($in) AND i.start >= ? AND i.start < ? AND i.status IN ('booked','showed','noshow')", [$from, $to]) as $i) {
            $k = $bucket((int) $i['start']) . '|' . $i['pos'] . '|' . $i['rn']; $rows[$k] ??= ['day' => $bucket((int) $i['start']), 'round' => $i['rn'], 'booked' => 0, 'showed' => 0, 'noshow' => 0, 'waiting' => 0];
            $rows[$k]['booked']++; $rows[$k][$i['status'] === 'booked' ? 'waiting' : $i['status']]++;
        }
        ksort($rows); $T = ['day' => 'Total', 'round' => '', 'booked' => 0, 'showed' => 0, 'noshow' => 0, 'waiting' => 0];
        foreach ($rows as &$r) { foreach (['booked', 'showed', 'noshow', 'waiting'] as $c) $T[$c] += $r[$c]; $r['show_rate'] = pct($r['showed'], $r['showed'] + $r['noshow']); } unset($r);
        $T['show_rate'] = pct($T['showed'], $T['showed'] + $T['noshow']);
        return $meta + ['cols' => [$week ? 'Week of' : 'Day', 'Round', 'Booked', 'Showed', 'No-show', 'Not yet marked', 'Show rate'], 'rows' => $rows ? array_map('array_values', [...array_values($rows), $T]) : []];
    }
    if ($kind === 'source') {
        $apps = all("SELECT a.source, a.source_detail, a.processed_at, a.hired_at,
            EXISTS (SELECT 1 FROM interviews i WHERE i.app_id = a.id AND i.status IN ('booked','showed','noshow')) AS bk,
            EXISTS (SELECT 1 FROM interviews i WHERE i.app_id = a.id AND i.status = 'showed') AS sh
            FROM applicants a WHERE a.loc_id IN ($in) AND a.applied_at >= ? AND a.applied_at < ?", [$from, $to]);
        $g = []; $add = function (string $k, string $src, string $det, array $a) use (&$g) { $g[$k] ??= ['source' => $src, 'detail' => $det, 'apps' => 0, 'processed' => 0, 'booked' => 0, 'showed' => 0, 'hired' => 0];
            $g[$k]['apps']++; if ($a['processed_at'] !== null || $a['bk']) $g[$k]['processed']++; if ($a['bk']) $g[$k]['booked']++; if ($a['sh']) $g[$k]['showed']++; if ($a['hired_at'] !== null) $g[$k]['hired']++; };
        foreach ($apps as $a) { $src = $a['source'] !== '' ? $a['source'] : 'Other'; $add($src . '|~all', $src, '(all)', $a); if ($a['source_detail'] !== '') $add($src . '|' . $a['source_detail'], $src, $a['source_detail'], $a); }
        $spend = []; foreach (all("SELECT source, SUM(amount) AS amt FROM spend WHERE loc_id IN ($in) AND month >= ? AND month <= ? GROUP BY source", [substr($fromD, 0, 7), substr($toD, 0, 7)]) as $s) $spend[$s['source']] = (float) $s['amt'];
        foreach ($spend as $src => $amt) $g[$src . '|~all'] ??= ['source' => $src, 'detail' => '(all)', 'apps' => 0, 'processed' => 0, 'booked' => 0, 'showed' => 0, 'hired' => 0];
        ksort($g); $rows = [];
        foreach ($g as $k => $r) {
            $isAll = str_ends_with($k, '|~all'); $sp = $isAll ? ($spend[$r['source']] ?? null) : null; $money = fn(int $n) => $sp !== null && $n > 0 ? number_format($sp / $n, 2, '.', '') : '';
            $rows[] = [$r['source'], $r['detail'], $r['apps'], $r['processed'], pct($r['processed'], $r['apps']), $r['booked'], pct($r['booked'], $r['apps']), $r['showed'], pct($r['showed'], $r['booked']), $r['hired'], pct($r['hired'], $r['showed']),
                $sp !== null ? number_format($sp, 2, '.', '') : '', $money($r['apps']), $money($r['showed']), $money($r['hired'])];
        }
        /* addition 9: people put back on the call list by reactivation, as their own source; what happened after */
        $re = all("SELECT a.react_at, a.hired_at,
            EXISTS (SELECT 1 FROM interviews i WHERE i.app_id = a.id AND i.booked_at >= a.react_at AND i.status IN ('booked','showed','noshow')) AS bk,
            EXISTS (SELECT 1 FROM interviews i WHERE i.app_id = a.id AND i.booked_at >= a.react_at AND i.status = 'showed') AS sh
            FROM applicants a WHERE a.loc_id IN ($in) AND a.react_at IS NOT NULL AND a.react_at >= ? AND a.react_at < ?", [$from, $to]);
        if ($re) { $c = count($re); $bk = count(array_filter($re, fn($x) => $x['bk'])); $sh = count(array_filter($re, fn($x) => $x['sh'])); $hi = count(array_filter($re, fn($x) => $x['hired_at'] !== null && (int) $x['hired_at'] >= (int) $x['react_at']));
            $rows[] = ['Reactivation', '(all)', $c, $c, pct($c, $c), $bk, pct($bk, $c), $sh, pct($sh, $bk), $hi, pct($hi, $sh), '', '', '', '']; }
        return $meta + ['cols' => ['Source', 'Ad / detail', 'Applications', 'Processed', '% processed', 'Booked', '% booked', 'Showed', '% of booked showed', 'Brought on board', '% of showed hired', 'Spend', 'Per application', 'Per show', 'Per hire'], 'rows' => $rows];
    }
    /* addition 3: who vetted (processed in the range) and who ran the interviews that showed (in the range) */
    $credit = function () use ($in, $from, $to): array {
        $c = [];
        foreach (all("SELECT vetted_by FROM applicants WHERE loc_id IN ($in) AND vetted_by <> '' AND processed_at >= ? AND processed_at < ?", [$from, $to]) as $v) { $c[$v['vetted_by']] ??= ['vetted' => 0, 'ran' => 0]; $c[$v['vetted_by']]['vetted']++; }
        foreach (all("SELECT done_by FROM interviews WHERE loc_id IN ($in) AND status = 'showed' AND done_by <> '' AND start >= ? AND start < ?", [$from, $to]) as $i) foreach (whoNames($i['done_by']) as $w) { $c[$w] ??= ['vetted' => 0, 'ran' => 0]; $c[$w]['ran']++; }
        return $c;
    };
    if ($kind === 'activity') {
        $p = []; $z = ['calls' => 0, 'connected' => 0, 'messages' => 0, 'booked' => 0, 'showed' => 0, 'noshow' => 0];
        foreach (all("SELECT by, outcome FROM calls WHERE loc_id IN ($in) AND at >= ? AND at < ?", [$from, $to]) as $c) { $p[$c['by']] ??= $z; $p[$c['by']]['calls']++;
            if (in_array($c['outcome'], CONNECTED, true)) $p[$c['by']]['connected']++; if (in_array($c['outcome'], ['lm1', 'lm2'], true)) $p[$c['by']]['messages']++; }
        foreach (all("SELECT booked_by, status FROM interviews WHERE loc_id IN ($in) AND booked_at >= ? AND booked_at < ? AND status <> 'rescheduled'", [$from, $to]) as $i) { $p[$i['booked_by']] ??= $z;
            $p[$i['booked_by']]['booked']++; if ($i['status'] === 'showed') $p[$i['booked_by']]['showed']++; if ($i['status'] === 'noshow') $p[$i['booked_by']]['noshow']++; }
        $cr = $credit(); foreach ($cr as $who => $_) $p[$who] ??= $z;
        ksort($p); $rows = []; foreach ($p as $who => $r) $rows[] = [$who, $r['calls'], $r['connected'], $r['messages'], $r['booked'], $r['showed'], $r['noshow'], pct($r['showed'], $r['showed'] + $r['noshow']), $cr[$who]['vetted'] ?? 0, $cr[$who]['ran'] ?? 0];
        return $meta + ['cols' => ['Caller', 'Calls', 'Connected', 'Left messages', 'Booked', 'Their bookings showed', 'No-show', 'Show rate', 'Vetted', 'Interviews run'], 'rows' => $rows];
    }
    if ($kind === 'bookedby') {
        $p = [];
        foreach (all("SELECT a.booked_by, a.hired_at, (SELECT MIN(booked_at) FROM interviews i WHERE i.app_id = a.id) AS first,
            EXISTS (SELECT 1 FROM interviews i WHERE i.app_id = a.id AND i.status = 'showed') AS sh, EXISTS (SELECT 1 FROM interviews i WHERE i.app_id = a.id AND i.status = 'noshow') AS ns
            FROM applicants a WHERE a.loc_id IN ($in) AND a.booked_by <> ''") as $a) {
            if ((int) $a['first'] < $from || (int) $a['first'] >= $to) continue;
            $p[$a['booked_by']] ??= ['people' => 0, 'showed' => 0, 'noshowOnly' => 0, 'hired' => 0]; $r = &$p[$a['booked_by']];
            $r['people']++; if ($a['sh']) $r['showed']++; elseif ($a['ns']) $r['noshowOnly']++; if ($a['hired_at'] !== null) $r['hired']++; unset($r);
        }
        $cr = $credit(); foreach ($cr as $who => $_) $p[$who] ??= ['people' => 0, 'showed' => 0, 'noshowOnly' => 0, 'hired' => 0];
        ksort($p); $rows = []; foreach ($p as $who => $r) $rows[] = [$who, $r['people'], $r['showed'], pct($r['showed'], $r['people']), $r['noshowOnly'], $r['hired'], pct($r['hired'], $r['people']), $cr[$who]['vetted'] ?? 0, $cr[$who]['ran'] ?? 0];
        return $meta + ['cols' => ['First booked by', 'People', 'Showed (any round)', '% showed', 'No-show, never showed', 'Brought on board', '% brought on board', 'Vetted', 'Interviews run'], 'rows' => $rows];
    }
    if ($kind === 'retention') {
        $now = time(); $m = [];
        foreach (all("SELECT hired_at, left_at, hire_role, onboard_by FROM applicants WHERE loc_id IN ($in) AND hired_at IS NOT NULL AND hired_at >= ? AND hired_at < ?", [$from, $to]) as $h) {
            $k = (new DateTimeImmutable('@' . $h['hired_at']))->setTimezone($tz)->format('Y-m');
            $m[$k] ??= ['hired' => 0, 'active' => 0, 'd7' => [0, 0], 'd30' => [0, 0], 'd90' => [0, 0], 'roles' => [], 'by' => []]; $m[$k]['hired']++; if ($h['left_at'] === null) $m[$k]['active']++;
            $rl = $h['hire_role'] !== '' ? $h['hire_role'] : '(no role)'; $m[$k]['roles'][$rl] = ($m[$k]['roles'][$rl] ?? 0) + 1;
            if ($h['onboard_by'] !== '') $m[$k]['by'][$h['onboard_by']] = ($m[$k]['by'][$h['onboard_by']] ?? 0) + 1;
            foreach ([7, 30, 90] as $d) { $at = (int) $h['hired_at'] + $d * 86400; if ($at > $now) continue; $m[$k]['d' . $d][1]++; if ($h['left_at'] === null || (int) $h['left_at'] > $at) $m[$k]['d' . $d][0]++; }
        }
        ksort($m); $rows = []; $f = fn(array $x) => $x[1] ? $x[0] . ' of ' . $x[1] . ' (' . pct($x[0], $x[1]) . ')' : 'not yet';
        $list = function (array $c) { ksort($c); return implode(', ', array_map(fn($k, $v) => "$k $v", array_keys($c), $c)); };
        foreach ($m as $k => $r) $rows[] = [$k, $r['hired'], $r['active'], $f($r['d7']), $f($r['d30']), $f($r['d90']), $list($r['roles']), $list($r['by'])];
        return $meta + ['cols' => ['Month hired', 'Brought on board', 'Still active', 'Active after 7 days', 'Active after 30 days', 'Active after 90 days', 'Roles', 'Brought on by'], 'rows' => $rows];
    }
    fail('Unknown report.');
}
