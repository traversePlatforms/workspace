<?php
declare(strict_types=1);
/* The brand guide interview's API (2026-12-11), loaded by api/cal.php for the ob* actions, after the sign-in is known. onboard.php explains.
 *   GET  obstate [&preview=1]          what the page needs: the switch, the questions, the answers so far, the uploads, whether to open it now
 *   POST obsave {preview?, step, answers?, later?}
 *   POST obupload (multipart: preview?, kind good|bad, file)
 *   POST obupmiss (multipart: preview?, kind, name, size, type, why)   15 Dec: a file the page held back, logged with the reason
 *   POST obdel {preview?, id}
 *   GET  obfile &id= [&thumb=1] [&preview=1]
 *   POST obfinish {preview?}            the guide and the plan; live and the first time: J.A.R.V.I.S.'s build conversation
 * Who: the person the switch names (Cammie), on this calendar's own client, only while the switch is on; Matthew's admin reads her answers
 * and has his own preview (brand-preview/, never a build, never seen by anyone else). Everyone else: 404, as if none of it existed. */
if (!defined('PC') || !function_exists('out')) { http_response_code(404); exit; }

if (!in_array(PC_COMPANY, PC_OB_APPS, true)) fail('No such thing here.', 404);
$obPreview = (string) ($_GET['preview'] ?? '') === '1' || !empty($body['preview']) || (string) ($_POST['preview'] ?? '') === '1';
$obCompany = PC_COMPANY !== '' ? PC_COMPANY : 'peak';
$obClient = pcState()['clients'][$obCompany] ?? null;
$obMine = !$ADMIN && $obClient && pcObFor($ME) && $ROLE === 'client' && inScope($obCompany);   /* the interviewee: an approver of this calendar's client */
if ($obPreview && !$ADMIN) fail('No such thing here.', 404);
if (!$obPreview && !$obMine && !($ADMIN && $action === 'obstate') && !($ADMIN && $action === 'obfile')) fail('No such thing here.', 404);
$obWrite = $obPreview || $obMine;   /* Matthew never writes Cammie's answers; his preview is his own */

if ($action === 'obstate') {
    $A = pcObRead($obPreview); $cfg = pcObCfg(); $first = trim((string) preg_split('/\s+/', $obPreview ? 'Matthew' : $ME)[0]);
    $guide = $A['done'] ? json_decode((string) @file_get_contents(pcObDir($obPreview) . '/brand-guide.json'), true) : null;
    $live = $ADMIN && !$obPreview ? pcObRead(false) : null;
    out(['ok' => true, 'on' => $cfg['on'], 'for' => $cfg['for'], 'mine' => $obMine, 'admin' => $ADMIN, 'preview' => $obPreview, 'company' => $obClient['name'] ?? $obCompany,
        'greeting' => pcObGreeting($first), 'questions' => pcObQuestions(),
        'answers' => $ADMIN && !$obPreview ? $live['answers'] : $A['answers'], 'step' => (int) ($ADMIN && !$obPreview ? $live['step'] : $A['step']),
        'uploads' => array_values((array) ($ADMIN && !$obPreview ? $live['uploads'] : $A['uploads'])), 'done' => (int) ($ADMIN && !$obPreview ? $live['done'] : $A['done']),
        'started' => (int) $A['started'], 'later' => (int) $A['later'],
        /* open it by itself: hers, switched on, not finished, and not put off with Maybe later in the last 12 hours */
        'auto' => $obMine && !$A['done'] && (int) $A['later'] < time() - 12 * 3600,
        'plan' => is_array($guide) ? ($guide['plan'] ?? null) : null, 'ticket' => (string) $A['ticket'],
        'limits' => ['image' => PC_OB_IMG_MAX, 'video' => PC_OB_VID_MAX, 'files' => PC_OB_FILES_MAX]]);
}
if ($action === 'obfile') {
    $p = pcObFilePath($obPreview, (string) ($_GET['id'] ?? ''), (string) ($_GET['thumb'] ?? '') === '1'); if (!$p) fail('No such file.', 404);
    $ext = strtolower(pathinfo($p, PATHINFO_EXTENSION));
    header_remove('Content-Type'); header('Content-Type: ' . (['jpg' => 'image/jpeg', 'mp4' => 'video/mp4', 'mov' => 'video/quicktime'][$ext] ?? 'application/octet-stream'));
    header('Cache-Control: private, max-age=3600'); header('Content-Length: ' . filesize($p)); readfile($p); exit;
}
if (!$isPost) fail('POST required', 405);
if (!$obWrite) fail('Only the person this is for can change it.', 403);

switch ($action) {
    case 'obsave': {
        try { $ans = array_key_exists('answers', $body) ? pcObCleanAnswers($body['answers']) : null; } catch (InvalidArgumentException $e) { fail($e->getMessage(), 413); }
        $step = max(0, min(99, (int) ($body['step'] ?? 0))); $later = !empty($body['later']);
        $A = pcObEdit($obPreview, function (array &$A) use ($ans, $step, $later, $ME) {
            if ($ans !== null) { $A['answers'] = $ans ?: (object) []; }
            $A['step'] = $step; if (!$A['started']) $A['started'] = pcNow(); $A['by'] = $ME; if ($later) $A['later'] = time();
            return $A;
        });
        out(['ok' => true, 'step' => $A['step'], 'saved' => $A['updated']]);
    }
    case 'obupload': {
        $f = $_FILES['file'] ?? null;
        /* 15 Dec: every upload that does not go in is logged with the reason (Cammie's "nothing happens" left no trace) */
        $obMiss = function (string $why) use ($f, $ME, $obPreview) { pcEvent(['t' => 'brand', 'by' => $ME, 'what' => 'upload refused' . ($obPreview ? ' (preview)' : '') . ': ' . pcClean(basename((string) ($f['name'] ?? '?')), 80) . ', ' . round(((int) ($f['size'] ?? 0)) / 1048576, 1) . ' MB, ' . pcClean((string) ($f['type'] ?? ''), 40) . ': ' . $why]); };
        if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) { $why = ($f['error'] ?? 0) === UPLOAD_ERR_INI_SIZE || ($f['error'] ?? 0) === UPLOAD_ERR_FORM_SIZE ? 'That file is too big to send from here.' : 'The file did not arrive. Try again.'; $obMiss($why . ' (code ' . (int) ($f['error'] ?? -1) . ')'); fail($why); }
        $r = pcObStoreUpload($obPreview, (string) $f['tmp_name'], (string) ($f['name'] ?? ''), (string) ($_POST['kind'] ?? ''));
        if (isset($r['error'])) { $obMiss($r['error']); fail($r['error'], 400); }
        pcEvent(['t' => 'brand', 'by' => $ME, 'what' => 'uploaded ' . $r['type'] . ($obPreview ? ' (preview)' : '')]);
        out(['ok' => true, 'upload' => $r]);
    }
    case 'obupmiss': { /* 15 Dec: a file the page itself held back (too big, HEIC), logged so Matthew can see why */
        pcEvent(['t' => 'brand', 'by' => $ME, 'what' => 'upload held back on the page' . ($obPreview ? ' (preview)' : '') . ': ' . pcClean(basename((string) ($_POST['name'] ?? '?')), 80) . ', ' . round(((int) ($_POST['size'] ?? 0)) / 1048576, 1) . ' MB, ' . pcClean((string) ($_POST['type'] ?? ''), 40) . ': ' . pcClean((string) ($_POST['why'] ?? ''), 160)]);
        out(['ok' => true]);
    }
    case 'obdel': { if (!pcObDelUpload($obPreview, (string) ($body['id'] ?? ''))) fail('No such file.', 404); out(['ok' => true]); }
    case 'obfinish': {
        [$md, $plan, $first] = pcObFinish($obPreview, $ME, (string) ($obClient['name'] ?? $obCompany));
        pcEvent(['t' => 'brand', 'by' => $ME, 'what' => 'brand guide finished' . ($obPreview ? ' (preview)' : '') . ', ' . count($plan['items']) . ' posts planned']);
        $ticket = '';
        if (!$obPreview && $first) {
            /* J.A.R.V.I.S.'s build conversation, in her name, marked "build" (the cloud watcher's build session; jv.php posts build makes drafts only,
               on this calendar's client, from the plan saved at this Finish). Written straight to the chat log: jvSend takes no "build" mode from a page. */
            $e = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('JV_LIB') : '';
            require_once ($e !== '' ? $e : (is_file(__DIR__ . '/jv-lib.php') ? __DIR__ . '/jv-lib.php' : dirname(__DIR__, 3) . '/shared/jv-chat/jv-lib.php'));
            jvInit(PC_JARVIS, 'posts');
            $TA = jvAll(true); do { $ticket = 'h' . (new DateTime('@' . jvNow()))->setTimezone(jvTz())->format('YmdHis') . bin2hex(random_bytes(2)); } while (isset($TA[$ticket]));
            $c = $plan['counts'];
            $text = "I've finished my brand guide. Please build my calendar as drafts: " . $c['regular'] . ' regular posts over the next 4 weeks, ' . $c['series'] . ' series posts and ' . $c['event'] . ' event posts' . ($plan['last'] ? ', through ' . $plan['last'] : '') . '.';
            $ok = jvAppend(['t' => 'msg', 'id' => $ticket, 'from' => $ME, 'text' => $text, 'ctx' => ['screen' => 'brand guide', 'client' => $obCompany], 'role' => $ROLE, 'scope' => $SCOPE, 'app' => $obCompany, 'mode' => 'build']);
            @chmod(jvLog(), 0600);
            if (!$ok) $ticket = ''; else pcObEdit(false, function (array &$A) use ($ticket) { $A['ticket'] = $ticket; });
        }
        out(['ok' => true, 'plan' => $plan, 'first' => $first, 'ticket' => $ticket, 'preview' => $obPreview]);
    }
}
fail('Unknown action.', 404);
