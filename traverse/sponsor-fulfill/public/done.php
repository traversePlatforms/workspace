<?php
/* The Mark done page (no sign-in): the link in a hand-off email, signed with the app's key (lib.php fxToken). It shows the one task and lets the
   person mark it done with an optional note or photo; that becomes the proof Matthew sees. A link from an older hand-off of the same item
   still works; a removed item or a bad link shows a plain refusal. Nothing else of the app is reachable from here. */
declare(strict_types=1);
require __DIR__ . '/lib.php';
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'");

function h($s): string { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function page(string $title, string $body, int $code = 200): void {
    http_response_code($code);
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
        . '<title>' . h($title) . '</title><style>body{font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;background:#f4f6f9;color:#13294b;margin:0}'
        . 'main{max-width:520px;margin:0 auto;padding:28px 18px}.card{background:#fff;border-radius:14px;padding:22px;box-shadow:0 2px 10px rgba(19,41,75,.08)}'
        . 'h1{font-size:22px;margin:0 0 6px}p{margin:8px 0}.mut{color:#5a6b85;font-size:14px}label{display:block;font-weight:600;margin:16px 0 6px}'
        . 'textarea{width:100%;box-sizing:border-box;min-height:90px;border:1px solid #c9d2df;border-radius:10px;padding:10px;font:inherit}'
        . 'button{margin-top:18px;width:100%;padding:14px;border:0;border-radius:12px;background:#13294b;color:#fff;font:600 17px system-ui,sans-serif;cursor:pointer}'
        . '.ok{color:#1d7a3a;font-weight:700}dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:14px 0}dt{color:#5a6b85}dd{margin:0;font-weight:600}</style></head>'
        . '<body><main><div class="card">' . $body . '</div><p class="mut" style="text-align:center">Sent for Matthew Sharpe</p></main></body></html>';
    exit;
}

$t = (string) ($_GET['t'] ?? ($_POST['t'] ?? ''));
$T = fxTokenRead($t);
if (!$T || !isset(FX_COMPANIES[$T['co']])) page('Link not valid', '<h1>This link is not valid</h1><p>Ask Matthew for a new one.</p>', 404);
$S = $T['co'] === 'peak' ? (fxPeakSponsors()[$T['id']] ?? null) : null;
$st = fxState(); $x = $st['companies'][$T['co']]['sponsors'][$T['id']] ?? null; $it = null;
if (is_array($x)) foreach ((array) ($x['items'] ?? []) as $i) if ($i['iid'] === $T['iid']) $it = $i;
if (!$S || !$it) page('Task not found', '<h1>This task is no longer on the list</h1><p>Nothing to do here. Ask Matthew if you think that is wrong.</p>', 404);
$cn = FX_COMPANIES[$T['co']]['name'];
$head = '<p class="mut">' . h($cn) . ' sponsor task</p><h1>' . h($it['name']) . '</h1><dl><dt>Sponsor</dt><dd>' . h($S['company']) . '</dd>'
    . ($it['due'] !== '' ? '<dt>Due</dt><dd>' . h(date('l j F', (int) strtotime($it['due']))) . '</dd>' : '') . '</dl>' . (($it['note'] ?? '') !== '' ? '<p>' . h($it['note']) . '</p>' : '');
if ($it['status'] === 'done') page('Already done', $head . '<p class="ok">Marked done on ' . h(date('j M Y, g:i a', (int) ($it['proof']['at'] ?? 0))) . '. Thank you.</p>');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    $note = fxClean($_POST['note'] ?? '', 1000); $photo = '';
    $f = $_FILES['photo'] ?? null;
    if (is_array($f) && (int) ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        if ((int) $f['error'] !== UPLOAD_ERR_OK || (int) $f['size'] > 12 * 1024 * 1024) page('Photo not taken', $head . '<p>The photo did not come through (12 MB at most). Go back and try again, or send it without the photo.</p>', 400);
        $info = @getimagesize((string) $f['tmp_name']);
        if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP, IMAGETYPE_GIF], true) || !function_exists('imagecreatefromstring')) page('Photo not taken', $head . '<p>That file is not a photo this page can take (JPEG, PNG, WebP). Go back and try again.</p>', 400);
        $im = @imagecreatefromstring((string) file_get_contents((string) $f['tmp_name']));
        if (!$im) page('Photo not taken', $head . '<p>The photo could not be read. Go back and try again.</p>', 400);
        $w = imagesx($im); $hh = imagesy($im); $sc = min(1, 1600 / max($w, $hh));
        $out = imagecreatetruecolor(max(1, (int) round($w * $sc)), max(1, (int) round($hh * $sc)));
        imagecopyresampled($out, $im, 0, 0, 0, 0, imagesx($out), imagesy($out), $w, $hh);   /* redrawn: no EXIF, no location */
        $dir = fxDir() . '/photos'; if (!is_dir($dir)) { @mkdir($dir, 0700, true); }
        $photo = bin2hex(random_bytes(12)) . '.jpg'; imagejpeg($out, $dir . '/' . $photo, 82); @chmod($dir . '/' . $photo, 0600);
    }
    $r = fxMutate(function (array &$s) use ($T, $note, $photo) {
        if (!is_array($s['companies'][$T['co']]['sponsors'][$T['id']]['items'] ?? null)) return false;
        $x = &$s['companies'][$T['co']]['sponsors'][$T['id']];
        foreach ($x['items'] as &$i) if ($i['iid'] === $T['iid']) {
            if ($i['status'] === 'done') return 'already';
            $i['status'] = 'done'; $by = is_array($i['task'] ?? null) ? (string) ($i['task']['name'] ?: $i['task']['to']) : '';
            $i['proof'] = ['note' => $note, 'photo' => $photo, 'at' => fxNow(), 'by' => $by, 'how' => 'Mark done link'];
            return 'done';
        }
        return false;
    });
    fxLogLine('done.log', ['co' => $T['co'], 'id' => $T['id'], 'iid' => $T['iid'], 'r' => $r, 'photo' => $photo !== '']);
    page('Thank you', $head . '<p class="ok">' . ($r === 'done' ? 'Marked done. Thank you!' : 'It was already marked done. Thank you!') . '</p>');
}

page('Mark done', $head . '<form method="post" enctype="multipart/form-data" action="done.php"><input type="hidden" name="t" value="' . h($t) . '">'
    . '<label for="note">Note (optional)</label><textarea id="note" name="note" maxlength="1000" placeholder="What was done, where, when"></textarea>'
    . '<label for="photo">Photo (optional)</label><input id="photo" name="photo" type="file" accept="image/*">'
    . '<button type="submit">Mark done</button></form>');
