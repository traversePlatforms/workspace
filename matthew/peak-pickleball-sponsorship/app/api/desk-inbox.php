<?php
/* The Inbox and reply alerts (2026-11-20). Matthew asked how Cai sees and answers partnerships@ (she has no Peak Microsoft account, so she
 * can't open it in Outlook), and: "I think the inbox tab is better but i dont think we currently have any notification that an email reply
 * has happened other then just looking right".
 *
 * The Inbox: every email that comes into Peak Partnerships' Inbox (partnerships@peakpickleball.us), as the Peak email sender reads it
 * (outbox-092b0f/peak/lib.php pmScan, every 5 minutes: `cron.php inbox`, started by the 5-minute cron). It calls deskInboxIn() for each one,
 * which only appends a row to inbox.log (no lock on the desk). The log is the record; desk.sqlite's table inbox is read from it the same way
 * the companies are (an offset and a hash of what was read, rebuilt when the log changed underneath). Rows:
 *   in      one email: who, the subject, when, their own words (the quoted history cut, at most 3,200 characters), attachments, where it is
 *           (mid, mb, imid: never sent to the page), cat (mail | other) and why it is Other (Microsoft or system notices, bounces,
 *           auto-replies, calendar answers, CourtReserve, STOP replies, which are handled by themselves), and the card it matched (w, id)
 *   claim   on/off: "Cai is answering this". Since 2026-11-23 a lock (Matthew: "when someone claims they are answering this does that
 *           prevent others from responding? because it should"): only the claimer replies to it, from the Inbox or from a card's Write an
 *           email to that address; only the claimer or an admin releases it; an admin may take it over (take: true). Replying claims it.
 *   done    on/off: pressed Done (the Done view keeps it)
 *   back    Back to To answer (2026-11-23): we replied but still owe them something
 *   hide    on/off: Remove, for one under Other (2026-11-23); a bounce's addresses and the cards they are on go with it (bounce)
 *   answered on/off: Mark as answered (2026-11-24), for one answered outside the desk (Outlook, a phone, a call): it then sorts as if a desk
 *           reply had gone at that moment (Waiting on them, the 14-day close, back to To answer when they write again); it cancels a back
 *           row before it (by the log's order, as a reply does); claimed: it took the claim (nobody held one), so Undo releases it again.
 * A claim carries over (2026-11-24): their newer email in the same thread counts as claimed by whoever holds the claim on the one before it,
 * worked out when read (inStates; no claim row is written on arrival); a claim or unclaim row on the newer email itself overrides it.
 * Which of the four lists an email is on (To answer, Waiting on them, Done, Other) is worked out when the list is read: inStates.
 *   attach  put on a company's card (a touch, as a matched reply is)
 *   rmail   the words of a reply sent from the Inbox with no card; reply: each reply's result
 *   read    the first time a seller opened it (it is then marked read in Peak Partnerships; nothing is ever moved or deleted)
 *   rcpt    who else their email went to (2026-11-26, Reply all): its To and Cc as Microsoft gives them, looked up the first time it is opened
 *           or answered (inRcpt) and kept, so it works for emails from before too
 * Sellers and admins see it; the read-only Claude Check account may look and never act; the Expo-only account doesn't get it.
 *
 * Alerts: Web Push to the desk app (each person turns it on per device in More, My email & booking link) and, optionally, a short email to
 * their own reply address. Who gets what (each person's own setting): a reply on a card someone owns goes to that owner ("Replies on my
 * companies", on by default); a reply to a Peak email blast (owner "Peak email" or nobody) and new Inbox mail go to everyone who has "New
 * Inbox mail" on (on by default once they turn alerts on). STOP replies, bounces and auto-replies alert nobody. Quiet hours 9 pm to 7 am
 * Mountain (on by default): held and delivered at 7. An email alert is a heads-up only ("Acme Corp replied: open the desk"), never the
 * email's words or the sender's address, at most one every 10 minutes per person (the rest wait and go together), off by default. The
 * queue is alerts.json (alerts.lock); devices push-subs.json; the desk's own Web Push key push-vapid.json (0600, made the first time it is
 * needed and never replaced). Delivered by alertsFlush(): the 5-minute run, the hourly run, `php desk.php alerts`.
 * 30 Nov (review item 8): delivery no longer holds alerts.lock while it talks to a push service or the mail helper (one slow phone, 10 s a
 * device, used to keep every save that queues an alert waiting). The run takes the lock twice, briefly: once to pick what is due (and count
 * the try), once to write what went. In between, nothing is locked but the run's own alerts-run.lock (one run at a time, so nothing goes
 * twice). A push that fails is tried again on later runs only to the devices it missed (pdev), and an email heads-up the same, up to
 * AL_TRIES; then it is dropped and the alerts log says so.
 *
 * My leads (2026-11-24, Matthew: "build the my leads section and just make sure responses that are from my emails come there and everything
 * else thats related to cai nneka brandon lance go to the inbox ... Also build in an option for me to send an email to the inbox"). He earns
 * a share of what his own outreach brings in, so the replies it produces are kept where only his login (IN_OWNER) can open them, as his
 * dated record. Rows:
 *   via      who an email answers, worked out once and kept (in the 'in' row since 24 Nov, or a via row for the ones before): the newest email
 *            Peak Partnerships sent to that address before it arrived (the Peak email sender's events.log: sent = a blast, deskmail = a desk
 *            email or an Inbox reply, tourmail = a tour confirmation), or, with none to that address, the newest one to the card it matched.
 *            own: me (a blast, all of which Matthew started, or one Matthew sent himself) | inbox (anyone else's, or nothing sent before)
 *   toin     Send to the Inbox: to (one person, claimed for them and alerted) or '' (the Inbox generally: unclaimed, the usual New Inbox
 *            mail alert), Matthew's note, ms (milliseconds, the order of toin and mback rows)
 *   mback    Bring back to My leads (only while nobody else has replied to it since it was sent)
 *   outcome  his Outcome line: st (Talking, Tour booked, Proposal sent, Signed, No), amount (whole dollars or null), note; dated, never edited
 * A thread (same sender + subject without Re:) is in one place: the place its first email's via says, unless someone other than Matthew had
 * already claimed, replied to or marked answered one of its emails before any Send to the Inbox (it stays in the Inbox), then the newest
 * toin / mback row decides. inLanes works it out when read. Anyone but Matthew never gets a My-leads email: not in the Inbox lists or counts,
 * not by id (404, as if there were none), not on a card's Activity (the touch with their words, his desk replies to it), not in the end-of-day
 * email, and its alerts go to Matthew only. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const IN_LOG = 'inbox.log';
const IN_V = '4';                   /* bump to rebuild the table from inbox.log after a change to how rows are read (4: My leads, 2026-11-24) */
const IN_OWNER = 'Matthew Sharpe';  /* My leads: his login; a reply to his emails makes the company his */
/* 7 Dec (Matthew: "any companies that respond claire and I should be the only people to see them and we should be the only people able to
   reply"): My leads is his and Claire's. Both see it, answer from it and get its alerts; nobody else gets any of it. */
const IN_TEAM = ['Matthew Sharpe', 'Claire'];
const IN_OUTCOMES = ['Talking', 'Tour booked', 'Proposal sent', 'Signed', 'No'];
const IN_FILE_MAX = 15 * 1048576;   /* attachments up to 15 MB download through the desk; bigger ones: open in Outlook */
const AL_GAP = 600;                 /* an email alert at most once every 10 minutes per person */
const AL_KEEP = 3 * 86400;          /* an alert not delivered in 3 days is dropped */
const AL_DEVICES = 6;               /* devices per person */
const AL_FILE = 'alerts.json';
const AL_TRIES = 6;                /* 30 Nov: a push or email heads-up that fails is tried again on the next runs, up to 6 times */

function inTestEnv(string $k): string { return in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv($k) : ''; }
function inNow(): int { $e = inTestEnv('DESK_NOW'); return ctype_digit($e) ? (int) $e : time(); }
function inIid(string $imid, string $mid): string { return substr(sha1('in|' . ($imid !== '' ? strtolower($imid) : $mid)), 0, 12); }

/* ---- the Peak email sender's door: one email from Peak Partnerships' Inbox ---- */
/** $m: from, name, subject, at, text, files (names), att ([[name, id, size, type, kind] ...]), mid, mb, imid, cat (mail|other), why, w, id
    (the card it matched), stop, auto. Appends one row; a new email that matched no card alerts the Inbox watchers. Returns the item's id. */
function deskInboxIn(array $m): string {
    $mid = clean($m['mid'] ?? '', 400); $imid = clean($m['imid'] ?? '', 300);
    if ($mid === '' && $imid === '') return '';
    /* Hiring (2026-12-01): a candidate's reply or calendar answer to an interview invite is kept in Hiring (desk-hiring.php hrMailIn), for
       the Hiring people only, and never written here, so no Inbox list, card, count, alert or report of anyone else can show it */
    if (function_exists('hrMailIn') && hrMailIn($m)) return '';
    $iid = inIid($imid, $mid);
    $text = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', str_replace("\r", '', (string) ($m['text'] ?? '')));
    $att = [];
    foreach ((array) ($m['att'] ?? []) as $a) if (is_array($a) && count($att) < 12)
        $att[] = ['n' => clean($a['name'] ?? 'attachment', 120) ?: 'attachment', 'id' => clean($a['id'] ?? '', 600), 'size' => max(0, (int) ($a['size'] ?? 0)), 'type' => clean($a['type'] ?? '', 100), 'kind' => clean($a['kind'] ?? '', 60)];
    $w = in_array($m['w'] ?? '', ['sponsor', 'expo'], true) ? (string) $m['w'] : ''; $id = $w !== '' ? clean($m['id'] ?? '', 40) : '';
    $cat = ($m['cat'] ?? '') === 'other' ? 'other' : 'mail';
    $row = ['t' => 'in', 'iid' => $iid, 'at' => (int) ($m['at'] ?? 0) ?: inNow(), 'from' => strtolower(clean($m['from'] ?? '', 160)), 'name' => clean($m['name'] ?? '', 80),
        'subject' => clean($m['subject'] ?? '', 200), 'text' => mb_substr(trim($text), 0, 3200), 'att' => $att, 'mid' => $mid, 'mb' => strtolower(clean($m['mb'] ?? '', 160)), 'imid' => $imid,
        'cat' => $cat, 'why' => clean($m['why'] ?? '', 80), 'w' => $w, 'id' => $id, 'stop' => !empty($m['stop']) ? 1 : 0, 'auto' => !empty($m['auto']) ? 1 : 0, 'seen' => inNow()];
    /* 16 Dec 2026 (Matthew: "automatic replies should still come to my lead section"): an auto-reply (Other) that answers his email (his
       blast, his desk email: inViaOf by address, card or domain) is mail in My leads, his alone; one to anyone else stays under Other */
    if ($cat === 'other' && !empty($row['auto'])) {
        try { $S = inSends(); if ($S !== null) { $v = inViaOf($row + ['card' => $id !== '' ? ['w' => $w, 'id' => $id] : null], $S); if (($v['own'] ?? '') === 'me') { $row['cat'] = $cat = 'mail'; $row['via'] = $v; } } }
        catch (Throwable $e) { error_log('peak desk via: ' . $e->getMessage()); }
    }
    /* My leads (2026-11-24): who it answers, decided now from what had been sent before it came (kept on the row) */
    if ($cat === 'mail' && empty($row['via'])) { try { $S = inSends(); if ($S !== null) $row['via'] = inViaOf($row + ['card' => $id !== '' ? ['w' => $w, 'id' => $id] : null], $S); } catch (Throwable $e) { error_log('peak desk via: ' . $e->getMessage()); } }
    if (!logAdd($row, IN_LOG)) return '';
    /* 11 Dec: matched by its domain to a send on a card (or to a card on that domain): on that card too, as Attach to a company does it
       (inAttach: their email on the card as a reply, no alert; the alerts below go as for an email on no card) */
    $v = is_array($row['via'] ?? null) ? $row['via'] : null;
    if ($id === '' && $v && in_array($v['how'] ?? '', ['domain', 'site'], true) && in_array($v['w'] ?? '', ['sponsor', 'expo'], true) && (string) ($v['org'] ?? '') !== '')
        try { inAttach($iid, (string) $v['w'], (string) $v['org'], IN_AF_BY); } catch (Throwable $e) { error_log('peak desk domain attach: ' . $e->getMessage()); }
    /* quiet: the one-time fill of emails already in the mailbox (`cron.php inbox-backfill`) alerts nobody; read: one already read in
       Outlook before the Inbox began goes to Done */
    if (!empty($m['read']) && $cat === 'mail') logAdd(['t' => 'done', 'iid' => $iid, 'on' => true, 'by' => 'Outlook', 'at' => inNow()], IN_LOG);
    if (!empty($m['quiet'])) return $iid;
    if ($cat === 'mail') {
        try {
            /* read from the log itself (no desk lock here): is it one of Matthew's? Then only he is told; one on a card is told by deskReplied */
            $mine = (inLanes(inAllRaw())[$iid]['lane'] ?? 'inbox') === 'me';
            if ($mine) { if ($id === '') alertNew('in:' . $iid, 'inbox', 'New email in My leads', './#myleads/' . $iid, inOwnerWho()); }
            elseif ($id === '') {
                /* 3 Dec evening: an answer to a seller's own email (not on a card) goes to that seller too; the Inbox watchers as before */
                $snd = ''; $v = is_array($row['via'] ?? null) ? $row['via'] : null;
                if ($v && ($v['own'] ?? '') === 'inbox' && (string) ($v['by'] ?? '') !== '') foreach (alPeople() as $n => $role) if (alKey($n) === alKey((string) $v['by']) && alPrefs($n)['mine'] && alReach($n)) $snd = $n;
                alertNew('in:' . $iid, 'inbox', $snd !== '' ? 'A reply to your email in the Inbox' : 'New email in the Inbox', './#inbox/' . $iid, array_values(array_unique(array_merge($snd !== '' ? [$snd] : [], alRecipients('inbox', '')))));
            }
        } catch (Throwable $e) { error_log('peak desk alert: ' . $e->getMessage()); }
    }
    return $iid;
}

/* ---- My leads (2026-11-24): who an email answers, and where its thread is ---- */
function inIsOwner(string $me): bool { return strcasecmp(trim($me), IN_OWNER) === 0; }
/** Matthew or Claire: My leads (7 Dec) */
function inTeam(): array { static $t = null; if ($t !== null) return $t; $j = jread('myleads-team.json', []); $w = array_values(array_filter(array_map('strval', (array) ($j['who'] ?? [])), fn($n) => trim($n) !== ''));
    return $t = $w ?: IN_TEAM; }   /* myleads-team.json {"who": [...]} overrides the names (the test runs use it); Matthew is always in it */
function inIsTeam(string $me): bool { if (inIsOwner($me)) return true; foreach (inTeam() as $n) if (strcasecmp(trim($me), $n) === 0) return true; return false; }
/** Matthew, when an alert can reach him (his own alert settings: New Inbox mail or Replies on my companies on) */
function inOwnerWho(): array { $o = []; foreach (array_unique(array_merge([IN_OWNER], inTeam())) as $n) { $p = alPrefs($n); if (($p['inbox'] || $p['mine']) && alReach($n)) $o[] = $n; } return $o; }
/** what Peak Partnerships sent, from the Peak email sender's own log (null when that log can't be read here) */
function inSends(): ?array {
    static $c = null, $sz = -2;
    if (!function_exists('pmRows') && function_exists('tmLoad')) tmLoad();
    if (!function_exists('pmRows') || !function_exists('pmData') || !function_exists('pmReady') || !pmReady()) return null;
    $f = pmData() . '/events.log'; clearstatcache(true, $f); $n = is_file($f) ? (int) filesize($f) : -1;
    if ($c !== null && $n === $sz) return $c;
    $o = [];
    foreach (pmRows() as $r) {
        $t = (string) ($r['t'] ?? ''); if (!in_array($t, ['sent', 'deskmail', 'tourmail'], true) || !empty($r['test'])) continue;
        if ($t !== 'sent' && empty($r['ok'])) continue;
        $to = strtolower(trim((string) ($r['to'] ?? ''))); if ($to === '') continue;
        $o[] = ['k' => $t, 'to' => $to, 'at' => (int) ($r['at'] ?? 0), 'by' => (string) ($r['by'] ?? ''), 'subject' => mb_substr((string) ($r['subject'] ?? ''), 0, 160), 'l' => (string) ($r['l'] ?? ''),
            'w' => (string) ($r['w'] ?? ''), 'org' => (string) ($r['org'] ?? ''), 'ref' => (string) ($r['ref'] ?? ($r['sid'] ?? ''))];
    }
    $c = $o; $sz = $n; return $o;
}
/* 11 Dec (Matthew: "we cant afford to miss stuff like this"): the blast went to events@overdriveraceway.com on 8 Dec; on 10 Dec their COO
   wrote a new email (new subject, no thread) from james@overdriveraceway.com. Only the exact address was matched, so it went to the shared
   Inbox and a seller answered it. Since then an email from nobody we wrote to is matched by its domain too: the newest earlier send to the same
   domain (how 'domain'), else a card whose website or contact email is on that domain and that got an automated send (how 'site'). Free and
   shared mail domains, and Peak's own, never match by domain (a gmail.com address says nothing about the company). Decided on arrival and
   kept on the row, as before: emails already in the log are not moved. */
const IN_FREE_DOMAINS = ['gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'rocketmail.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'aol.com',
    'icloud.com', 'me.com', 'mac.com', 'comcast.net', 'protonmail.com', 'proton.me', 'att.net', 'sbcglobal.net', 'gmx.com', 'zoho.com', 'peakpickleball.us'];
/** an address's domain, '' when it has none or it is a free / shared mail domain (IN_FREE_DOMAINS) */
function inDomOf(string $e): string {
    $d = strtolower(trim((string) substr((string) strrchr(trim($e), '@'), 1)));
    return $d === '' || !str_contains($d, '.') || in_array($d, IN_FREE_DOMAINS, true) ? '' : $d;
}
/** an automated send: a blast (all Matthew's) or a desk email sent by "Peak email" itself */
function inAutoSend(array $x): bool { return $x['k'] === 'sent' || ($x['k'] === 'deskmail' && $x['by'] === PE_BY); }
/** the card on the sender's domain (its website or a contact's email) that got an automated send before $t: its newest send before $t, or null */
function inSiteSend(string $dom, int $t, array $S): ?array {
    if ($dom === '' || !function_exists('recsAll')) return null;
    $got = []; foreach ($S as $x) if ($x['org'] !== '' && in_array($x['w'], ['sponsor', 'expo'], true) && $x['at'] < $t && inAutoSend($x)) $got[$x['w']][$x['org']] = 1;
    $best = null;
    foreach ($got as $w => $ids) {
        $C = recsAll($w);
        foreach (array_keys($ids) as $id) {
            $R = $C[(string) $id] ?? null; if (!$R || !empty($R['off'])) continue;
            $hit = normSite((string) ($R['site'] ?? '')) === $dom; if (!$hit) foreach (recEmails($R) as $e) if (inDomOf($e) === $dom) { $hit = true; break; }
            if (!$hit) continue;
            foreach ($S as $x) if ($x['w'] === $w && $x['org'] === (string) $id && $x['at'] < $t && (!$best || $x['at'] >= $best['at'])) $best = $x;
        }
    }
    return $best;
}
/** a reply's subject with its Re:/Fwd: prefixes off, lower case; '' when it isn't a reply or is too short to say anything (21 Dec) */
function inSubjKey(string $s): string {
    $s = trim($s); if (!preg_match('/^(re|aw|sv)\s*:/i', $s)) return '';
    $k = mb_strtolower(trim((string) preg_replace('/^(\s*(re|fw|fwd|aw|sv)\s*(\[\d+\])?\s*:\s*)+/i', '', $s)));
    return mb_strlen($k) >= 12 ? $k : '';
}
/** the send an email answers: the newest one to their address before it came, else the newest one to the card it is on, else (11 Dec, $dom)
    the newest one to their domain, else the newest one to a card on their domain that got an automated send; own: me | inbox */
function inViaOf(array $R, array $S, bool $dom = true): array {
    $from = strtolower(trim((string) ($R['from'] ?? ''))); $t = (int) ($R['at'] ?? 0); $best = null; $how = 'address';
    foreach ($S as $x) if ($from !== '' && $x['to'] === $from && $x['at'] < $t && (!$best || $x['at'] >= $best['at'])) $best = $x;
    $cw = (string) ($R['card']['w'] ?? ''); $cid = (string) ($R['card']['id'] ?? '');
    if (!$best && $cid !== '') { $how = 'card'; foreach ($S as $x) if ($x['w'] === $cw && $x['org'] === $cid && $x['at'] < $t && (!$best || $x['at'] >= $best['at'])) $best = $x; }
    $d = $dom ? inDomOf($from) : '';
    if (!$best && $d !== '') { $how = 'domain'; foreach ($S as $x) if (inDomOf($x['to']) === $d && $x['at'] < $t && (!$best || $x['at'] >= $best['at'])) $best = $x; }
    if (!$best && $d !== '') { $how = 'site'; $best = inSiteSend($d, $t, $S); }
    /* 21 Dec (Matthew: "any responses to my automation should immediately go to me"): Jacob Anderson of LANFest got the expo follow-up at
       his lanfest.com address and answered it from lfest.org, in the same thread. Address, card and domain all missed, so it sat in the
       shared Inbox. Now a reply ("Re: ...") from outside Peak (never our own team's emails) whose subject is an automated send's subject is matched to the newest such send before it */
    if (!$best && $from !== '' && !(function_exists('inOurs') && inOurs($from))) { $sj = inSubjKey((string) ($R['subject'] ?? '')); if ($sj !== '') { $how = 'subject'; foreach ($S as $x) if (inAutoSend($x) && $x['at'] < $t && inSubjKey('Re: ' . $x['subject']) === $sj && (!$best || $x['at'] >= $best['at'])) $best = $x; } }
    if (!$best) return ['k' => 'none', 'own' => 'inbox', 'how' => '', 'by' => '', 'at' => 0, 'subject' => '', 'l' => '', 'to' => '', 'set' => inNow()];
    $by = $best['k'] === 'sent' ? ($best['by'] !== '' ? $best['by'] : IN_OWNER) : $best['by'];
    /* a desk email Claire sent for Matthew (2026-11-24, desk-outreach.php) is his: for, from outreach.log by the send's ref */
    $for = $best['k'] === 'deskmail' && !inIsTeam($best['by']) ? otForRef((string) ($best['ref'] ?? '')) : '';
    /* 30 Nov: a desk email sent automatically (by "Peak email": a signed contract's copy and the welcome package) is Matthew's, as his blasts are */
    return ['k' => $best['k'], 'own' => $best['k'] === 'sent' || inIsTeam($best['by']) || inIsTeam($for) || ($best['k'] === 'deskmail' && $best['by'] === PE_BY) ? 'me' : 'inbox', 'how' => $how, 'by' => $by, 'at' => $best['at'], 'subject' => $best['subject'], 'l' => $best['l'], 'to' => $best['to'], 'set' => inNow()]
        + ($for !== '' ? ['for' => $for] : []) + (($how === 'domain' || $how === 'site') && $best['org'] !== '' ? ['w' => $best['w'], 'org' => $best['org']] : []);
}
/** who a desk email was sent for (2026-11-24): '' unless the outreach account (Claire) sent it on Matthew's behalf; outreach.log, read here
    without the desk's lock (the Peak email sender calls deskInboxIn) */
const OT_LOG = 'outreach.log';
function otForRef(string $ref): string {
    if ($ref === '') return '';
    static $m = null, $sz = -2; $f = DATA_DIR . '/' . OT_LOG; clearstatcache(true, $f); $n = is_file($f) ? (int) filesize($f) : -1;
    if ($m === null || $n !== $sz) { $m = []; foreach (logRows(OT_LOG) as $r) if (($r['t'] ?? '') === 'osend' && (string) ($r['ref'] ?? '') !== '') $m[(string) $r['ref']] = (string) ($r['for'] ?? ''); $sz = $n; }
    return $m[$ref] ?? '';
}
/** every email straight from inbox.log, without the table (for the sender's door, which takes no desk lock) */
function inAllRaw(): array {
    $C = []; $fh = @fopen(DATA_DIR . '/' . IN_LOG, 'rb'); if (!$fh) return [];
    while (($line = fgets($fh)) !== false) { $r = json_decode($line, true); if (!is_array($r) || empty($r['iid'])) continue; $k = (string) $r['iid']; $x = inApply($C[$k] ?? null, $r); if ($x) $C[$k] = $x; }
    fclose($fh); return array_values($C);
}
/** where each email is: iid => [lane me|inbox, why '' | sent | held | unknown, held (who), rel (the newest Send to the Inbox), ev (every toin and
    mback row of the thread, oldest first), via (what the thread's first email answers), first (its iid)] */
function inLanes(array $all): array {
    $o = []; $T = []; $KM = inKeys($all);
    foreach ($all as $R) { $k = $KM[(string) $R['iid']] ?? ''; if ($k === '') $o[(string) $R['iid']] = ['lane' => 'inbox', 'why' => '', 'ev' => [], 'via' => $R['via'] ?? null]; else $T[$k][] = $R; }
    foreach ($T as $L) {
        usort($L, fn($a, $b) => [(int) $a['at'], (string) $a['iid']] <=> [(int) $b['at'], (string) $b['iid']]);
        /* 2 Dec: the thread's first email from them (a reply from Peak's own team is never what decides whose the thread is) */
        $F = $L[0]; foreach ($L as $Y) if (!inStaff($Y)) { $F = $Y; break; }
        $via = $F['via'] ?? null; $ev = [];
        foreach ($L as $R) { foreach ($R['toin'] ?? [] as $x) $ev[] = ['t' => 'toin', 'iid' => (string) $R['iid']] + $x; foreach ($R['mback'] ?? [] as $x) $ev[] = ['t' => 'mback', 'iid' => (string) $R['iid']] + $x; }
        usort($ev, fn($a, $b) => (int) ($a['ms'] ?? 0) <=> (int) ($b['ms'] ?? 0));
        $rel0 = PHP_INT_MAX; foreach ($ev as $e) if ($e['t'] === 'toin') { $rel0 = (int) $e['at']; break; }
        $lane = 'inbox'; $why = ''; $held = '';
        if (!$via) $why = 'unknown';
        elseif (($via['own'] ?? '') === 'me') {
            /* 30 Nov (Matthew: "Make sure any responses to automated emails come to me and can only be viewed and responded to by me. I am
               making percentages on those sales brought in."): the old exception (someone else had already claimed, replied to or marked one
               of its emails answered before My leads began, so it stayed in the Inbox) is gone; those are his too. $held is still worked out
               for the record (laneHeld) but no longer moves it. Only his own Send to the Inbox puts one in front of the others. */
            foreach ($L as $R) {
                if (!empty($R['claim']) && !inIsTeam((string) $R['claim']['by']) && (int) $R['claim']['at'] < $rel0) $held = (string) $R['claim']['by'];
                foreach ($R['replies'] ?? [] as $x) if (!empty($x['ok']) && !inIsTeam((string) $x['by']) && (int) $x['at'] < $rel0) $held = (string) $x['by'];
                if (!empty($R['answered']) && !inIsTeam((string) $R['answered']['by']) && (int) $R['answered']['at'] < $rel0) $held = (string) $R['answered']['by'];
            }
            $last = $ev ? $ev[count($ev) - 1] : null; if ($last && $last['t'] === 'toin') $why = 'sent'; else $lane = 'me';
        }
        $rel = null; if ($why === 'sent') $rel = $ev[count($ev) - 1];
        foreach ($L as $R) $o[(string) $R['iid']] = ['lane' => $lane, 'why' => $why, 'held' => $held, 'rel' => $rel, 'ev' => $ev, 'via' => $via, 'first' => (string) $F['iid'], 'thread' => array_map(fn($y) => (string) $y['iid'], $L)];
    }
    return $o;
}
/** may this person see this email at all (a My-leads one: Matthew only) */
function inSees(string $iid, string $me): bool { return inIsTeam($me) || (inLanes(inAll())[$iid]['lane'] ?? 'inbox') !== 'me'; }
/** a card's email (their words on a touch, by its mid / imid) that is one of Matthew's My leads */
function inMailPrivate(array $mail): bool {
    $mid = (string) ($mail['mid'] ?? ''); $imid = (string) ($mail['imid'] ?? ''); if ($mid === '' && $imid === '') return false;
    return (inLanes(inAll())[inIid($imid, $mid)]['lane'] ?? 'inbox') === 'me';
}
/** what a card must not show anyone but Matthew: the My-leads emails by where they are in the mailbox, and the touch refs they were put on with */
function inPrivate(): array {
    $P = ['m' => [], 'i' => [], 'r' => []]; $all = inAll(); $L = inLanes($all);
    foreach ($all as $R) if (($L[(string) $R['iid']]['lane'] ?? '') === 'me') {
        if ((string) ($R['mid'] ?? '') !== '') $P['m'][(string) $R['mid']] = 1;
        if ((string) ($R['imid'] ?? '') !== '') $P['i'][strtolower((string) $R['imid'])] = 1;
        $P['r']['inbox:' . $R['iid']] = 1;
    }
    return $P;
}
function inPrivHit(?array $mail, array $P): bool {
    if (!is_array($mail)) return false;
    return ((string) ($mail['mid'] ?? '') !== '' && isset($P['m'][(string) $mail['mid']])) || ((string) ($mail['imid'] ?? '') !== '' && isset($P['i'][strtolower((string) $mail['imid'])]));
}
/** a card without Matthew's My-leads emails: their touches, his desk emails answering them and those emails' touches.
    30 Nov: their reply is not simply gone: the others see a line with no words ("Replied to Matthew's email. Matthew is handling it"), so
    nobody reaches out over it. The line has its own key (a Remove on it finds nothing) and no ref. A reply logged with no email kept (the
    sender's older "the reply is in Matthew's Peak Outlook" and unsubscribe-link touches, by "Peak email") is a reply to his email too. */
function inStub(array $t): array {
    $stop = !empty($t['mail']['stop']) || stripos((string) ($t['note'] ?? ''), 'asked not to be emailed again') !== false || stripos((string) ($t['note'] ?? ''), 'unsubscribe') !== false;
    /* 16 Dec: an automatic reply to his email is his too; the others see that it was one */
    if (($t['out'] ?? '') === 'auto') return ['k' => 'p' . substr(sha1((string) ($t['k'] ?? '') . '|priv'), 0, 9), 'm' => 'email', 'out' => 'auto', 'when' => (int) ($t['when'] ?? 0), 'by' => (string) ($t['by'] ?? ''), 'auto' => 1, 'priv' => 1,
        'note' => 'An automatic reply to Matthew’s email. Matthew is handling it: please don’t reach out to them about it.'];
    return ['k' => 'p' . substr(sha1((string) ($t['k'] ?? '') . '|priv'), 0, 9), 'm' => 'email', 'out' => 'replied', 'when' => (int) ($t['when'] ?? 0), 'by' => (string) ($t['by'] ?? ''), 'auto' => 1, 'priv' => 1,
        'note' => $stop ? 'Asked not to be emailed again, in answer to Matthew’s email. No more emails.' : 'Replied to Matthew’s email. Matthew is handling it: please don’t reach out to them about it.'];
}
function inCardHide(array $R, array $P): array {
    $refs = [];
    foreach ($R['dmails'] ?? [] as $ref => $d) if (inPrivHit(is_array($d['re'] ?? null) ? $d['re'] : null, $P) || isset($P['r']['inbox:' . (string) ($d['fwd'] ?? '')])) { $refs[(string) $ref] = 1; unset($R['dmails'][$ref]); }
    $hid = 0;
    if (isset($R['touches'])) {
        $o = [];
        foreach ($R['touches'] as $t) {
            $mail = is_array($t['mail'] ?? null) ? $t['mail'] : null; $ref = (string) ($t['ref'] ?? '');
            if (isset($refs[$ref])) { $hid++; continue; }   /* his own desk reply to one of them */
            /* 16 Dec: a reply or auto-reply to Matthew's email that the desk's Inbox never had as mail (deskReplied / deskAutoReplied mark it
               his), or one read from his own mailbox on a card he owns (the ones from before that mark): his as well */
            $hisBox = $mail && in_array($t['out'] ?? '', ['replied', 'auto'], true) && (!empty($mail['his'])
                || ((string) ($R['owner'] ?? '') === IN_OWNER && (!empty($mail['mine']) || ((string) ($mail['mb'] ?? '') !== '' && strtolower((string) $mail['mb']) !== DESK_SHARED_MB))));
            if (inPrivHit($mail, $P) || $hisBox || ($ref !== '' && isset($P['r'][$ref])) || (!$mail && ($t['m'] ?? '') === 'email' && ($t['out'] ?? '') === 'replied' && (string) ($t['by'] ?? '') === PE_BY)) { $hid++; $o[] = inStub($t); continue; }
            $o[] = $t;
        }
        $R['touches'] = $o;
    }
    /* the sender's "They replied to the email: answer them" follow-up (set before My leads began) goes with the reply it was for, unless a
       reply the others can see is left on the card */
    if ($hid && (string) ($R['next']['by'] ?? '') === 'Peak email' && str_starts_with((string) ($R['next']['what'] ?? ''), 'They replied to the email')) {
        $vis = false; foreach ($R['touches'] as $t) if (($t['out'] ?? '') === 'replied' && empty($t['priv'])) $vis = true;
        if (!$vis) $R['next'] = null;
    }
    return $R;
}
/** the desk users an email can be sent to: the sellers and admins, not Matthew, not the read-only Claude Check */
function inPeople(): array {
    $o = []; foreach (jread('accounts.json', ['codes' => []])['codes'] as $a) { $n = (string) ($a['name'] ?? ''); if ($n !== '' && $n !== 'Claude Check' && !inIsTeam($n) && in_array((string) ($a['role'] ?? ''), ['admin', 'seller'], true)) $o[$n] = 1; }
    $o = array_keys($o); sort($o); return $o;
}
function inMs(): int { $e = inTestEnv('DESK_NOW'); return ctype_digit($e) ? (int) $e * 1000 + (int) (fmod(microtime(true), 1) * 1000) : (int) floor(microtime(true) * 1000); }
/** Send to the Inbox (2026-11-24, Matthew: "similiar to how i would send them to Jen in sixfold"): to one person (claimed for them on every
    email of the thread, and they are alerted) or the Inbox generally ($to '': Matthew's own claims let go, the New Inbox mail alert), with his
    note. The thread's later emails follow it there. */
function inToInbox(string $iid, string $to, string $note, string $me): array {
    if (!inIsTeam($me)) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
    $note = mb_substr(trim((string) preg_replace('/[\x00-\x09\x0B-\x1F\x7F]+/u', ' ', str_replace("\r", '', $note))), 0, 600);
    if ($to !== '' && !in_array($to, inPeople(), true)) return ['ok' => false, 'error' => 'Pick someone from the desk, or the Inbox.', 'code' => 400];
    $r = withLock(function () use ($iid, $to, $note, $me) {
        $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
        $all = inAll(); $L = inLanes($all)[$iid] ?? null;
        if (!$L || $L['lane'] !== 'me') return ['ok' => false, 'error' => 'This one is not in My leads.', 'code' => 400];
        inRow(['t' => 'toin', 'iid' => $iid, 'to' => $to, 'note' => $note, 'by' => $me, 'ms' => inMs()]);
        foreach ($L['thread'] as $x) {
            $own = null; foreach ($all as $Y) if ((string) $Y['iid'] === $x) $own = !empty($Y['cx']) ? ($Y['claim'] ?? null) : null;
            if ($to !== '') inRow(['t' => 'claim', 'iid' => $x, 'on' => true, 'by' => $to, 'set' => $me]);
            elseif ($own && inIsTeam((string) $own['by'])) inRow(['t' => 'claim', 'iid' => $x, 'on' => false, 'by' => $me]);
        }
        return ['ok' => true, 'newest' => (string) $L['thread'][count($L['thread']) - 1]];
    });
    if (empty($r['ok'])) return $r;
    try {
        $key = 'toin:' . $iid . ':' . inMs(); $url = './#inbox/' . $r['newest'];
        if ($to !== '') alertNew($key, 'inbox', first_name($me) . ' sent you an email to answer', $url, alReach($to) ? [$to] : []);
        else alertNew($key, 'inbox', 'New email in the Inbox', $url, array_values(array_filter(alRecipients('inbox', ''), fn($n) => !inIsTeam($n))));
    } catch (Throwable $e) { error_log('peak desk alert: ' . $e->getMessage()); }
    return ['ok' => true, 'to' => $to];
}
function first_name(string $n): string { return strtok($n, ' ') ?: $n; }
/** Bring back to My leads: only while nobody other than Matthew has replied to it (or marked it answered) since it was sent; claims made
    for someone by the Send are let go */
function inBringBack(string $iid, string $me): array {
    if (!inIsTeam($me)) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
    return withLock(function () use ($iid, $me) {
        $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
        $all = inAll(); $L = inLanes($all)[$iid] ?? null;
        if (!$L || $L['why'] !== 'sent' || !$L['rel']) return ['ok' => false, 'error' => 'This one was not sent to the Inbox.', 'code' => 400];
        $since = (int) $L['rel']['at'];
        foreach ($all as $Y) if (in_array((string) $Y['iid'], $L['thread'], true)) {
            foreach ($Y['replies'] ?? [] as $x) if (!empty($x['ok']) && !inIsTeam((string) $x['by']) && (int) $x['at'] >= $since) return ['ok' => false, 'error' => $x['by'] . ' has replied to it since, so it stays in the Inbox.', 'code' => 409];
            if (!empty($Y['answered']) && !inIsTeam((string) $Y['answered']['by']) && (int) $Y['answered']['at'] >= $since) return ['ok' => false, 'error' => $Y['answered']['by'] . ' has answered it since, so it stays in the Inbox.', 'code' => 409];
        }
        inRow(['t' => 'mback', 'iid' => $iid, 'by' => $me, 'ms' => inMs()]);
        foreach ($all as $Y) if (in_array((string) $Y['iid'], $L['thread'], true) && !empty($Y['claim']) && !inIsTeam((string) $Y['claim']['by'])) inRow(['t' => 'claim', 'iid' => (string) $Y['iid'], 'on' => false, 'by' => $me]);
        return ['ok' => true];
    });
}
/** his Outcome line (Talking / Tour booked / Proposal sent / Signed / No, an amount, a note): a dated row; nothing is ever changed or deleted */
function inOutcome(string $iid, array $b, string $me): array {
    if (!inIsTeam($me)) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
    $st = (string) ($b['st'] ?? ''); if (!in_array($st, IN_OUTCOMES, true)) return ['ok' => false, 'error' => 'Pick how it stands.', 'code' => 400];
    $amt = $b['amount'] ?? null; $amt = $amt === null || trim((string) $amt) === '' ? null : (int) round((float) preg_replace('/[^\d.]/', '', (string) $amt));
    if ($amt !== null && ($amt < 0 || $amt > 10000000)) return ['ok' => false, 'error' => 'That amount does not look right.', 'code' => 400];
    $note = mb_substr(trim((string) preg_replace('/[\x00-\x09\x0B-\x1F\x7F]+/u', ' ', (string) ($b['note'] ?? ''))), 0, 600);
    return withLock(function () use ($iid, $st, $amt, $note, $me) {
        $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
        $L = inLanes(inAll())[$iid] ?? null; if (!$L || ($L['lane'] !== 'me' && $L['why'] !== 'sent')) return ['ok' => false, 'error' => 'This one is not in My leads.', 'code' => 400];
        inRow(['t' => 'outcome', 'iid' => $iid, 'st' => $st, 'amount' => $amt, 'note' => $note, 'by' => $me]);
        return ['ok' => true];
    });
}

/* ---- the table, read from inbox.log ---- */
function inDb(): PDO { static $ok = false; $db = db(); if (!$ok) { $db->exec('CREATE TABLE IF NOT EXISTS inbox (iid TEXT PRIMARY KEY, at INTEGER NOT NULL, rec TEXT NOT NULL)'); $ok = true; } return $db; }
function inApply(?array $R, array $r): ?array {
    $t = (string) ($r['t'] ?? ''); $by = (string) ($r['by'] ?? ''); $at = (int) ($r['at'] ?? 0);
    if ($t === 'in') { if ($R) return $R; unset($r['t']); return $r + ['claim' => null, 'done' => null, 'replies' => [], 'card' => ($r['id'] ?? '') !== '' ? ['w' => $r['w'], 'id' => $r['id'], 'by' => 'Peak email', 'at' => (int) $r['at']] : null, 'read' => 0, 'rmails' => []]; }
    if (!$R) return null;
    switch ($t) {
        case 'claim': $R['claim'] = !empty($r['on']) ? ['by' => $by, 'at' => $at] : null; $R['cx'] = 1; break;   /* cx: a claim row of its own (overrides a carried-over one) */
        case 'done': $R['done'] = !empty($r['on']) ? ['by' => $by, 'at' => $at] : null; break;
        case 'attach': $R['card'] = ['w' => (string) $r['w'], 'id' => (string) $r['id'], 'by' => $by, 'at' => $at]; break;
        case 'read': if (empty($R['read'])) $R['read'] = $at; break;
        case 'back': $R['back'] = ['by' => $by, 'at' => $at]; break;   /* Back to To answer (2026-11-23) */
        case 'answered':   /* Mark as answered (2026-11-24): cancels a back row before it; Undo puts that back unless a newer one came since */
            if (!empty($r['on'])) { $R['answered'] = ['by' => $by, 'at' => $at, 'claimed' => !empty($r['claimed']), 'back' => $R['back'] ?? null]; $R['back'] = null; }
            elseif (!empty($R['answered'])) { $R['back'] = $R['back'] ?? ($R['answered']['back'] ?? null); $R['answered'] = null; }
            break;
        case 'hide': $R['hide'] = !empty($r['on']) ? ['by' => $by, 'at' => $at, 'bounce' => (array) ($r['bounce'] ?? [])] : null; break;   /* Remove, from Other */
        case 'rcpt': if (empty($R['rcpt'])) $R['rcpt'] = ['to' => (array) ($r['to'] ?? []), 'cc' => (array) ($r['cc'] ?? [])] + (!empty($r['miss']) ? ['miss' => 1] : []); break;   /* Reply all (2026-11-26); miss: Microsoft had no copy (2 Dec) */
        /* the bounce check (2026-12-02, inSweep): checked once; an undeliverable notice is Other whatever the sender called it */
        case 'ndr': $R['ndr'] = ['to' => array_values(array_map('strval', (array) ($r['to'] ?? []))), 'at' => $at]; if (($R['cat'] ?? '') !== 'other') { $R['cat'] = 'other'; $R['why'] = 'bounce'; } break;
        case 'rmail': $x = $r; unset($x['t'], $x['iid']); $R['rmails'][(string) $r['ref']] = $x; break;
        /* My leads (2026-11-24) */
        case 'via': if ((empty($R['via']) || !empty($r['fix'])) && is_array($r['via'] ?? null)) $R['via'] = $r['via']; break;   /* fix: a corrected match (21 Dec, LANFest) */
        case 'toin': $R['toin'][] = ['to' => (string) ($r['to'] ?? ''), 'note' => (string) ($r['note'] ?? ''), 'by' => $by, 'at' => $at, 'ms' => (int) ($r['ms'] ?? $at * 1000)]; break;
        case 'mback': $R['mback'][] = ['by' => $by, 'at' => $at, 'ms' => (int) ($r['ms'] ?? $at * 1000)]; break;
        case 'outcome': $R['outcomes'][] = ['st' => (string) ($r['st'] ?? ''), 'amount' => isset($r['amount']) ? (int) $r['amount'] : null, 'note' => (string) ($r['note'] ?? ''), 'by' => $by, 'at' => $at]; break;
        /* Inbox auto-filing (9 Dec 2026): filed by itself (inAutoFile), or put back by a person (then never filed again by itself) */
        case 'afile': if (!empty($r['on'])) $R['afile'] = ['by' => $by, 'at' => $at, 'why' => (string) ($r['why'] ?? ''), 'line' => (string) ($r['line'] ?? ''), 'w' => (string) ($r['w'] ?? ''), 'id' => (string) ($r['id'] ?? '')];
            else { $R['afile'] = null; $R['afileOff'] = ['by' => $by, 'at' => $at]; } break;
        case 'fwd': $R['fwds'][] = ['ref' => (string) ($r['ref'] ?? ''), 'ok' => !empty($r['ok']), 'to' => (string) ($r['to'] ?? ''), 'by' => $by, 'at' => $at]; break;   /* Forward (2026-12-08) */
        case 'reply': {
            $x = ['ref' => (string) ($r['ref'] ?? ''), 'ok' => !empty($r['ok']), 'why' => (string) ($r['why'] ?? ''), 'to' => (string) ($r['to'] ?? ''), 'by' => $by, 'at' => $at] + (!empty($r['cc']) ? ['cc' => (string) $r['cc']] : []);
            $R['replies'] = array_values(array_filter($R['replies'] ?? [], fn($y) => $y['ref'] !== $x['ref'])); $R['replies'][] = $x;
            if ($x['ok']) { $R['back'] = null; if (!empty($R['answered'])) $R['answered']['back'] = null; }   /* a reply after Back to To answer: Waiting again (by the log's order, not the clock) */
            break;
        }
    }
    return $R;
}
function inSync(bool $locked = false): void {
    $f = DATA_DIR . '/' . IN_LOG; clearstatcache(true, $f); $size = is_file($f) ? (int) filesize($f) : 0; inDb();
    if (metaGet('inbox:v') === IN_V && (int) (metaGet('inbox:off') ?? 0) === $size) return;
    if (!$locked) { withLock(fn() => inSync(true)); return; }
    $db = inDb(); $db->exec('BEGIN IMMEDIATE');
    try {
        clearstatcache(true, $f); $size = is_file($f) ? (int) filesize($f) : 0; $off = (int) (metaGet('inbox:off') ?? 0);
        if (metaGet('inbox:v') !== IN_V || $off > $size || prefixHash($f, $off) !== (string) (metaGet('inbox:ph') ?? '')) { $db->exec('DELETE FROM inbox'); $off = 0; }
        $C = []; $dirty = [];
        $get = function (string $iid) use (&$C, $db) {
            if (!array_key_exists($iid, $C)) { $q = $db->prepare('SELECT rec FROM inbox WHERE iid = ?'); $q->execute([$iid]); $v = $q->fetchColumn(); $C[$iid] = $v === false ? null : json_decode((string) $v, true); }
            return $C[$iid];
        };
        if ($size > $off) {
            $fh = fopen($f, 'rb'); fseek($fh, $off);
            while (($line = fgets($fh)) !== false) {
                if (substr($line, -1) !== "\n") break;
                $off += strlen($line); $r = json_decode($line, true); if (!is_array($r) || empty($r['iid'])) continue;
                $iid = (string) $r['iid']; $was = $get($iid); $now = inApply($was, $r); if ($now !== $was) { $C[$iid] = $now; $dirty[$iid] = 1; }
            }
            fclose($fh);
        }
        $q = $db->prepare('INSERT INTO inbox (iid, at, rec) VALUES (?, ?, ?) ON CONFLICT (iid) DO UPDATE SET at = excluded.at, rec = excluded.rec');
        foreach (array_keys($dirty) as $iid) if ($C[$iid]) $q->execute([$iid, (int) $C[$iid]['at'], json_encode($C[$iid], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)]);
        metaSet('inbox:off', (string) $off); metaSet('inbox:ph', prefixHash($f, $off)); metaSet('inbox:v', IN_V);
        $db->exec('COMMIT');
    } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
}
function inGet(string $iid): ?array {
    if (!preg_match('/^[0-9a-f]{12}$/', $iid)) return null;
    inSync(); $q = inDb()->prepare('SELECT rec FROM inbox WHERE iid = ?'); $q->execute([$iid]); $v = $q->fetchColumn(); return $v === false ? null : json_decode((string) $v, true);
}
function inAll(): array {
    static $fill = true;
    inSync(); $A = array_map(fn($r) => json_decode((string) $r['rec'], true), inDb()->query('SELECT rec FROM inbox ORDER BY at DESC, iid')->fetchAll());
    /* My leads (2026-11-24): an email from before the via was kept on its row gets a via row, once, from the sender's log as it stood */
    if ($fill) {
        $need = array_filter($A, fn($R) => ($R['cat'] ?? '') === 'mail' && empty($R['via']));
        if ($need) { $fill = false; $S = inSends(); if ($S !== null) { foreach ($need as $R) logAdd(['t' => 'via', 'iid' => (string) $R['iid'], 'via' => inViaOf($R, $S, false), 'at' => inNow()], IN_LOG); return inAll(); } }
    }
    return $A;
}
function inRow(array $row): void { if (!logAdd($row + ['at' => time()] + deskGoMark(), IN_LOG)) throw new RuntimeException('The Inbox log could not be written.'); }
/* ---- the four lists (2026-11-23, Matthew): To answer | Waiting on them | Done | Other. Worked out when the list is read, from the rows; no
   job runs. The thread an email is in: the same sender and the same subject without "Re:" / "Fw:" (the Peak email sender keeps no thread
   id for an incoming email, and a reply from the desk goes in the same thread, so their answer comes back as "RE: <subject>").
     done      pressed Done (Undo: Not done)
     open      "Back to To answer" (a back row; a reply after it clears it) not older than their newer email: we still owe them something
     done      superseded: they wrote again in the same thread (the newer email is its own row, on To answer until it is answered)
     wait      we replied (a reply that went) and nothing newer came from them: Waiting on them; 14 days of that counts as Done
               ("Closed: no reply in 14 days")
     open      the rest: nobody on our side has replied yet
   Other (notices, bounces, auto-replies): Remove hides one (a hide row; Undo puts it back); nothing leaves the log. */
const IN_WAIT_DAYS = 14;
function inSubj(string $s): string { return trim((string) preg_replace('/\s+/u', ' ', mb_strtolower((string) preg_replace('/^\s*((re|aw|fw|fwd|sv|antw|wg)\s*(\[\d+\])?\s*:\s*)+/iu', '', $s)))); }
function inThread(array $R): string { $f = strtolower(trim((string) ($R['from'] ?? ''))); return $f === '' || ($R['cat'] ?? '') === 'other' ? '' : $f . '|' . inSubj((string) ($R['subject'] ?? '')); }
/** the last answer on our side: a desk reply that went, or Mark as answered (2026-11-24) */
function inReplyAt(array $R): int { $t = (int) ($R['answered']['at'] ?? 0); foreach ($R['replies'] ?? [] as $x) if (!empty($x['ok'])) $t = max($t, (int) $x['at']); return $t; }
/** who gave that last answer */
function inReplyBy(array $R): string { $t = (int) ($R['answered']['at'] ?? 0); $b = (string) ($R['answered']['by'] ?? ''); foreach ($R['replies'] ?? [] as $x) if (!empty($x['ok']) && (int) $x['at'] >= $t) { $t = (int) $x['at']; $b = (string) $x['by']; } return $b; }

/* ---- Answered from Outlook (12 Dec 2026, Matthew: "emails to answer" showed Mind Quest, CR Hormone Health and Mash Mechanix, which he had
   answered from Outlook as Peak Partnerships, and Zenith) ----
   The 7 Dec look (mail/public/lib.php pmOutlookAnswered) reads only his own mailbox's Sent Items. An answer sent from Outlook as Peak
   Partnerships lands in the shared mailbox's Sent Items, so the desk never heard of it. inSentLook() reads both Sent Items (read only: never
   sends, moves or marks anything) at most every IN_SENT_GAP seconds, from the 5-minute run (alertsFlush) or `php desk.php sentlook`, and keeps
   only when and to whom (sent-items.json, IN_SENT_KEEP days; never a subject or words). inStates1 then counts an email answered when a send to
   its sender's address came after it. */
const IN_SENT_FILE = 'sent-items.json';
const IN_SENT_KEEP = 60 * 86400;
const IN_SENT_GAP = 240;
const IN_AUTO_GAP = 120;        /* their "thanks for your inquiry" within 2 minutes of our email to them */
const IN_AUTO_LEN = 400;        /* ... and short */
function inSentLook(bool $force = false): array {
    $o = ['ok' => true, 'read' => 0, 'kept' => 0, 'boxes' => []];
    if (in_array(PHP_SAPI, ['cli', 'cli-server'], true) && (string) getenv('PEAK_MAIL_MOCK') !== '' && inTestEnv('DESK_SENTLOOK') === '') return $o + ['skip' => 'test'];   /* the tests turn it on where it is tested */
    if (!function_exists('tmLoad') || tmLoad() !== '' || !function_exists('pmConn') || empty(pmConn()['connected'])) return ['ok' => false, 'error' => 'the Peak email sender is not connected here'] + $o;
    $J = jread(IN_SENT_FILE, []); $J = is_array($J) ? $J : []; $L = is_array($J['sends'] ?? null) ? $J['sends'] : []; $last = is_array($J['last'] ?? null) ? $J['last'] : [];
    $now = inNow(); $seen = []; foreach ($L as $x) $seen[(string) ($x['id'] ?? '')] = 1; $changed = false;
    $boxes = ['me' => '/v1.0/me', 'shared' => '/v1.0/users/' . rawurlencode(defined('PM_SHARED') ? PM_SHARED : 'partnerships@peakpickleball.us')];
    foreach ($boxes as $b => $base) {
        $lt = (int) ($last[$b] ?? 0); if (!$force && $lt > 0 && $now - $lt < IN_SENT_GAP) continue;
        $since = $lt > 0 ? $lt - 600 : $now - 14 * 86400; $ok = true; $n = 0;
        $path = $base . '/mailFolders/sentitems/messages?$select=id,internetMessageId,sentDateTime,toRecipients,ccRecipients&$top=50&$filter=' . rawurlencode('sentDateTime ge ' . gmdate('Y-m-d\TH:i:s\Z', $since)) . '&$orderby=' . rawurlencode('sentDateTime desc');
        for ($p = 0; $p < 10 && $path !== ''; $p++) {
            [$s, $j] = pmGraph('GET', $path);
            if ($s !== 200) { $ok = false; $o['boxes'][$b] = 'not read (' . $s . ')'; break; }
            foreach ((array) ($j['value'] ?? []) as $m) {
                $at = (int) strtotime((string) ($m['sentDateTime'] ?? '')); if ($at <= 0) continue; $n++;
                $to = []; foreach (array_merge((array) ($m['toRecipients'] ?? []), (array) ($m['ccRecipients'] ?? [])) as $r) { $e = strtolower(trim((string) ($r['emailAddress']['address'] ?? ''))); if (filter_var($e, FILTER_VALIDATE_EMAIL)) $to[] = $e; }
                $id = substr(sha1($b . '|' . (string) (($m['internetMessageId'] ?? '') ?: ($m['id'] ?? $at))), 0, 16);
                if (!$to || isset($seen[$id])) continue; $seen[$id] = 1; $L[] = ['id' => $id, 'b' => $b, 'at' => $at, 'to' => array_values(array_unique(array_slice($to, 0, 40)))]; $changed = true;
            }
            $nx = (string) ($j['@odata.nextLink'] ?? ''); $path = $nx !== '' ? (string) preg_replace('#^https?://[^/]+(/graph)?#', '', $nx) : '';
        }
        $o['read'] += $n; if ($ok) { $last[$b] = $now; $changed = true; $o['boxes'][$b] = $o['boxes'][$b] ?? 'read'; } else $o['ok'] = false;
    }
    $L = array_values(array_filter($L, fn($x) => (int) ($x['at'] ?? 0) >= $now - IN_SENT_KEEP)); usort($L, fn($a, $b) => (int) $a['at'] <=> (int) $b['at']);
    if ($changed && !jwrite(IN_SENT_FILE, ['last' => $last, 'sends' => $L])) return ['ok' => false, 'error' => 'sent-items.json could not be written'] + $o;
    $o['kept'] = count($L); return $o;
}
/** every send to an address we know of, address => [[at, how, box] ...]: the two Sent Items (inSentLook) and the desk's own email log
    (desk emails, Inbox replies and tour confirmations). A blast (and its Sent Items copy: the same address within 10 minutes) is 'blast': it
    answers nothing, it only explains their automatic reply that came within two minutes of it */
function inOutSends(): array {
    static $c = null, $sig = '';
    $f = DATA_DIR . '/' . IN_SENT_FILE; clearstatcache(true, $f); $S = inSends() ?? [];
    $g = (is_file($f) ? filemtime($f) . ':' . filesize($f) : '-') . '|' . count($S); if ($c !== null && $g === $sig) return $c;
    $o = []; $blast = []; $desk = [];
    foreach ($S as $x) { if (inAutoSend($x)) { $blast[$x['to']][] = (int) $x['at']; $o[$x['to']][] = [(int) $x['at'], 'blast', 'shared', '']; continue; } $desk[$x['to']][] = (int) $x['at']; $o[$x['to']][] = [(int) $x['at'], 'desk', 'shared', (string) $x['ref']]; }
    $J = jread(IN_SENT_FILE, []);
    foreach ((array) ($J['sends'] ?? []) as $x) {
        $at = (int) ($x['at'] ?? 0); $b = (string) ($x['b'] ?? '');
        foreach ((array) ($x['to'] ?? []) as $e) {
            $e = strtolower((string) $e); $isB = false; foreach ($blast[$e] ?? [] as $t) if (abs($t - $at) <= 600) { $isB = true; break; }
            $isD = false; foreach ($desk[$e] ?? [] as $t) if (abs($t - $at) <= 600) { $isD = true; break; }
            if (!$isD) $o[$e][] = [$at, $isB ? 'blast' : 'outlook', $b, ''];   /* the Sent Items copy of a desk email: the desk's own log row counts instead */
        }
    }
    $c = $o; $sig = $g; return $o;
}
/** the newest send to this email's sender after it came (or, for a short one just after a blast of ours: their automatic reply to it) */
function inOutAfter(array $OUT, array $R, array $skip = [], bool $again = false): ?array {
    $f = strtolower(trim((string) ($R['from'] ?? ''))); if ($f === '' || empty($OUT[$f])) return null;
    $at = (int) $R['at']; $short = mb_strlen(trim((string) ($R['text'] ?? ''))) <= IN_AUTO_LEN; $best = null;
    foreach ($OUT[$f] as [$t, $how, $b, $ref]) {
        if ($ref !== '' && isset($skip[$ref])) continue;   /* an Inbox reply: it answers its own conversation (the thread rule), not their other emails */
        /* 12 Dec later (Mash Mechanix: Matthew's desk email at 1:01:34 pm, their same "Thank you for your inquiry" again 7 seconds later):
           after a person's email the two-minute window counts only for a short email word for word the same as one they sent before ($again):
           an autoresponder repeats itself, a person answering quickly does not */
        if (($how === 'blast' || $again) ? ($short && $t < $at && $t >= $at - IN_AUTO_GAP) || ($how !== 'blast' && $t >= $at) : $t >= $at) {   /* 12 Dec: the two-minute auto-reply window is for our automatic emails only: a person's quick short answer to a person's email is To answer */ if (!$best || $t > $best['at']) $best = ['at' => $t, 'how' => $how, 'box' => $b] + ($t < $at ? ['auto' => true] : []); }
    }
    return $best;
}
/** who holds the claim on each email (2026-11-24): its own claim row, else the one carried over from the email before it in the same thread
    (oldest first, so it carries along a chain). iid => [claim or null, the iid it came from or ''] */
function inClaims(array $all): array {
    $o = []; $T = []; $KM = inKeys($all);
    foreach ($all as $R) { $k = $KM[(string) $R['iid']] ?? ''; if ($k === '') $o[(string) $R['iid']] = [$R['claim'] ?? null, '']; else $T[$k][] = $R; }
    foreach ($T as $L) {
        usort($L, fn($a, $b) => [(int) $a['at'], (string) $a['iid']] <=> [(int) $b['at'], (string) $b['iid']]);
        $prev = [null, '']; $pid = '';
        foreach ($L as $R) {
            $iid = (string) $R['iid'];
            $o[$iid] = !empty($R['cx']) || !empty($R['claim']) ? [$R['claim'] ?? null, ''] : ($prev[0] ? [$prev[0], $prev[1] !== '' ? $prev[1] : $pid] : [null, '']);
            $prev = $o[$iid]; $pid = $iid;
        }
    }
    return $o;
}
/** the claim that counts for one email (its own, or carried over) */
function inClaimOf(string $iid): ?array { return inClaims(inAll())[$iid][0] ?? null; }
/** iid => ['b' => open|wait|done|other|removed, 'how' => done|auto|newer|back|'' , 'at' => when it got there, 'newer' => iid, 'claim' => who holds
    it (its own or carried over), 'cfrom' => the earlier email a carried-over claim is on] for every email */
function inStates(array $all, ?int $now = null): array {
    $S = inStates1($all, $now); $K = inClaims($all); $L = inLanes($all);
    foreach ($S as $iid => $x) {
        $S[$iid]['claim'] = $K[$iid][0] ?? null; if (($K[$iid][1] ?? '') !== '') $S[$iid]['cfrom'] = $K[$iid][1];
        $S[$iid]['lane'] = $L[$iid]['lane'] ?? 'inbox'; $S[$iid]['lw'] = $L[$iid]['why'] ?? ''; $S[$iid]['rel'] = $L[$iid]['rel'] ?? null;   /* My leads (2026-11-24) */
    }
    return $S;
}
function inStates1(array $all, ?int $now = null): array {
    $now ??= inNow(); $newest = []; $S = []; $K = inKeys($all); $staff = []; $tmax = [];
    foreach ($all as $R) {
        $k = $K[(string) $R['iid']] ?? ''; if ($k === '') continue;
        if (inStaff($R)) { $staff[$k][] = $R; continue; }   /* 2 Dec: our own team's email is our answer, never their newer email */
        if (!isset($newest[$k]) || (int) $R['at'] > (int) $newest[$k]['at']) $newest[$k] = $R;
        /* 12 Dec: the newest desk answer anywhere in the conversation (a reply or Mark as answered on any of its emails) */
        $ra = inReplyAt($R); if ($ra > ($tmax[$k][0] ?? 0)) $tmax[$k] = [$ra, inReplyBy($R)];
    }
    $OUT = inOutSends(); $RR = []; foreach ($all as $R) foreach ($R['replies'] ?? [] as $x) if ((string) ($x['ref'] ?? '') !== '') $RR[(string) $x['ref']] = 1;
    $nt = fn(array $R) => mb_substr(mb_strtolower(trim((string) preg_replace('/\s+/u', ' ', (string) ($R['text'] ?? '')))), 0, IN_AUTO_LEN + 1);
    $TX = []; foreach ($all as $R) { $f = strtolower(trim((string) ($R['from'] ?? ''))); $x = $nt($R); if ($f !== '' && $x !== '') $TX[$f][$x][] = (int) $R['at']; }
    $again = function (array $R) use ($TX, $nt): bool { $f = strtolower(trim((string) ($R['from'] ?? ''))); foreach ($TX[$f][$nt($R)] ?? [] as $t) if ($t < (int) $R['at']) return true; return false; };
    foreach ($all as $R) {
        $iid = (string) $R['iid'];
        if (!empty($R['afile'])) { $S[$iid] = ['b' => 'filed', 'how' => (string) $R['afile']['why'], 'at' => (int) $R['afile']['at']]; continue; }   /* 9 Dec: Filed for you */
        /* 3 Dec evening (Matthew, of the "Undeliverable" notices: "they probably should just be gone right?"): one the bounce check took off
           is 'gone': in no list and no count (Removed keeps what a person removed). The bounce stays on the card and the do-not-email list;
           nothing leaves inbox.log. */
        $rb = fn(array $R) => empty($R['hide']) ? 'other' : ((string) ($R['hide']['by'] ?? '') === IN_NDR_BY ? 'gone' : 'removed');
        if (($R['cat'] ?? '') === 'other') { $S[$iid] = ['b' => $rb($R), 'how' => '', 'at' => (int) ($R['hide']['at'] ?? 0)]; continue; }
        /* 2 Dec (Matthew: "One says To answer but it's a response Nneka already put out to Dana"): an email from Peak's own team (any
           @peakpickleball.us address, Peak Partnerships itself, a desk person's own reply address), say Nneka's Reply all, is our answer in
           the conversation it belongs to (inKeys): never a row of its own to answer. One that belongs to no conversation here sits under
           Other ("From Peak's own team"), where Remove takes it off. */
        if (inStaff($R)) { $k = $K[$iid] ?? ''; $S[$iid] = $k !== '' ? ['b' => 'ours', 'how' => '', 'at' => (int) $R['at']] : ['b' => $rb($R), 'how' => 'staff', 'at' => (int) ($R['hide']['at'] ?? 0)]; continue; }
        if (!empty($R['done'])) { $S[$iid] = ['b' => 'done', 'how' => 'done', 'at' => (int) $R['done']['at']]; continue; }
        $k = $K[$iid] ?? ''; $N = $k !== '' ? $newest[$k] : null; $newerAt = $N && (string) $N['iid'] !== $iid && (int) $N['at'] > (int) $R['at'] ? (int) $N['at'] : 0;
        $rep = inReplyAt($R); $back = (int) ($R['back']['at'] ?? 0);
        /* the newest email from our own team after theirs (2 Dec): it counts as a reply that went, credited to whoever wrote it */
        $sr = null; foreach ($staff[$k] ?? [] as $Y) if ((int) $Y['at'] >= (int) $R['at'] && (!$sr || (int) $Y['at'] > (int) $sr['at'])) $sr = $Y;
        $srAt = $sr ? (int) $sr['at'] : 0; if ($srAt > $rep) $rep = $srAt;
        /* 12 Dec 2026 (Matthew: My leads "emails to answer" counted emails he had already answered): an email is answered when anything went
           to them after it came: a desk reply on another email of the same conversation, or a send to their address from his Outlook or
           Peak Partnerships' Sent Items (inSentLook) or the desk's own email log (not a blast). A short automatic "thanks for your inquiry"
           that came within two minutes of a blast to them answers nothing: it waits on them. */
        $out = null; $T = $k !== '' ? ($tmax[$k] ?? null) : null;
        if ($T && $T[0] >= (int) $R['at'] && $T[0] > $rep) $out = ['at' => $T[0], 'how' => 'thread', 'by' => $T[1]];
        $os = inOutAfter($OUT, $R, $RR, $again($R)); if ($os && $os['at'] > max($rep, $out['at'] ?? 0)) $out = $os;
        $oAt = $out ? (int) $out['at'] : 0; if ($oAt > $rep) $rep = $oAt;
        if ($back > 0 && $back >= $newerAt && $back >= $srAt && $back >= $oAt) $S[$iid] = ['b' => 'open', 'how' => 'back', 'at' => $back];
        elseif ($newerAt) $S[$iid] = ['b' => 'done', 'how' => 'newer', 'at' => $newerAt, 'newer' => (string) $N['iid']];
        elseif ($rep) $S[$iid] = $now - $rep >= IN_WAIT_DAYS * 86400 ? ['b' => 'done', 'how' => 'auto', 'at' => $rep + IN_WAIT_DAYS * 86400] : ['b' => 'wait', 'how' => '', 'at' => $rep];
        else $S[$iid] = ['b' => 'open', 'how' => '', 'at' => (int) $R['at']];
        if ($sr) $S[$iid]['staff'] = ['by' => inStaffWho($sr), 'at' => $srAt, 'iid' => (string) $sr['iid']];
        if ($out && $oAt === $rep && ($S[$iid]['b'] ?? '') !== 'open') $S[$iid]['out'] = $out;
    }
    return $S;
}
/* ---- Peak's own team in the Inbox (2026-12-02) ---- */
/** from Peak's own side: any @peakpickleball.us address, Peak Partnerships, the sending mailbox, or a desk person's own reply address */
function inStaff(array $R): bool { static $c = []; $e = strtolower(trim((string) ($R['from'] ?? ''))); if ($e === '' || ($R['cat'] ?? '') !== 'mail') return false; return $c[$e] ??= inOurs($e); }
/** who on the desk wrote it: the desk person with that first name, else the name on the email, else the address */
function inStaffWho(array $R): string {
    $nm = trim((string) ($R['name'] ?? '')); $f = strtolower((string) (strtok($nm !== '' ? $nm : (string) strtok((string) $R['from'], '@'), ' .') ?: ''));
    foreach (array_keys(alPeople()) as $n) if ($f !== '' && strtolower((string) strtok($n, ' ')) === $f) return $n;
    return $nm !== '' ? $nm : (string) $R['from'];
}
/** iid => the conversation each email is in ('' = none): theirs by sender and subject (inThread); one from our own team joins the
    conversation it answers: the same subject without "RE:", with one of its To or Cc as the sender (rcpt, looked up once by inSweep), else
    the only sender with that subject; the newest of theirs before ours, else the first after. Worked out when read; nothing is stored. */
function inKeys(array $all): array {
    static $memo = []; $sig = ''; foreach ($all as $R) $sig .= $R['iid'] . (is_array($R['rcpt'] ?? null) ? 'r' : '') . ($R['cat'] ?? '') . ','; $sig = md5($sig);
    if (isset($memo[$sig])) return $memo[$sig];
    $o = []; $ext = [];
    foreach ($all as $R) { if (inStaff($R)) continue; $k = inThread($R); $o[(string) $R['iid']] = $k; if ($k !== '') $ext[inSubj((string) $R['subject'])][] = $R; }
    foreach ($all as $R) {
        if (!inStaff($R)) continue;
        $sj = inSubj((string) $R['subject']); $C = $sj !== '' ? ($ext[$sj] ?? []) : [];
        $rc = []; if (is_array($R['rcpt'] ?? null)) foreach (array_merge((array) ($R['rcpt']['to'] ?? []), (array) ($R['rcpt']['cc'] ?? [])) as $x) $rc[] = strtolower((string) ($x['address'] ?? ''));
        if ($rc) $C = array_values(array_filter($C, fn($x) => in_array(strtolower((string) $x['from']), $rc, true)));
        elseif (count(array_unique(array_map(fn($x) => strtolower((string) $x['from']), $C))) > 1) $C = [];   /* a shared subject (a blast's "RE:") and no To or Cc to tell them apart: none */
        $best = null; foreach ($C as $x) if ((int) $x['at'] <= (int) $R['at'] && (!$best || (int) $x['at'] > (int) $best['at'])) $best = $x;
        if (!$best) foreach ($C as $x) if (!$best || (int) $x['at'] < (int) $best['at']) $best = $x;
        $o[(string) $R['iid']] = $best ? inThread($best) : '';
    }
    if (count($memo) > 8) $memo = [];
    return $memo[$sig] = $o;
}
/** an undeliverable notice (2026-12-02): the sender's own rule (pmIsNdr: postmaster, mailer-daemon, Microsoft Exchange, "Undeliverable",
    "Delivery Status Notification (Failure)" ...), never a delay warning; or a system notice whose words carry a 5.x.x code and a failure */
function inIsNdr(array $R): bool {
    if (($R['why'] ?? '') === 'bounce') return true;
    $from = strtolower((string) ($R['from'] ?? '')); $sub = (string) ($R['subject'] ?? ''); $txt = (string) ($R['text'] ?? '');
    if (preg_match('/\b(delay|delayed|will retry|warning)\b/i', $sub)) return false;
    if (preg_match('/^(postmaster|mailer-daemon|microsoftexchange[0-9a-f]*|mail-daemon)@/i', $from)) return true;
    if (preg_match('/^\s*(undeliverable|undelivered|delivery (has )?failed|delivery failure|delivery status notification \(failure\)|mail delivery (failed|subsystem)|returned mail|failure notice|message not delivered)/i', $sub)) return true;
    return (bool) (preg_match('/\b5\.\d{1,3}\.\d{1,3}\b/', $txt) && preg_match('/(could ?n.?t be delivered|wasn.?t delivered|was not delivered|delivery (has )?failed|undeliverable|address (rejected|not found)|recipient (address )?rejected|does ?n.?t exist|user unknown|mailbox (unavailable|not found))/i', $txt)
        && (($R['cat'] ?? '') === 'other' || preg_match('/^(no-?reply|postmaster|mailer|bounces?)[@.+-]/i', $from)));
}
/** the bounce check (2026-12-02, Matthew: "Build out something that checks for undeliverables and removes them"), run when the Inbox is
    read (and `php desk.php inbox-bounces`): each undeliverable notice not checked yet. The addresses it names that Peak Partnerships emailed
    or that are on a card: on the card an "Email bounced" touch (once; the contact shows Bounced), on the Peak email sender's do-not-email list
    (a bounce row, as its own read writes: never emailed again), and the notice is taken off by itself ("The bounce check"; since 3 Dec evening in no list, not even Removed). One that names
    none of ours stays under Other for a person to look at. An ndr row marks it checked: the run never does one twice. Then (our own team's
    emails) the To and Cc of up to 6 not looked up yet, so inKeys can tell which conversation each answers. Returns the counts. */
const IN_NDR_BY = 'The bounce check';
function inSweep(bool $force = false): array {
    static $ran = false; $n = ['checked' => 0, 'caught' => 0, 'addresses' => 0, 'cards' => 0, 'suppressed' => 0, 'rcpt' => 0];
    if ($ran && !$force) return $n; $ran = true;
    $all = inAll(); $todo = array_values(array_filter($all, fn($R) => empty($R['ndr']) && inIsNdr($R)));
    if ($todo) {
        $sent = []; foreach ((array) inSends() as $x) $sent[$x['to']] = 1;
        $card = []; foreach (['sponsor', 'expo'] as $w) foreach (recs($w) as $C) if (empty($C['off'])) {
            foreach (recEmails($C) as $e) $card[strtolower($e)] = 1;
            foreach ($C['touches'] ?? [] as $t) if (($t['out'] ?? '') === 'bounced' && (string) ($t['to'] ?? '') !== '') $card[strtolower((string) $t['to'])] = 1;   /* a bounce the card already has */
        }
        foreach ($todo as $R) {
            $iid = (string) $R['iid']; $n['checked']++;
            $hit = array_values(array_filter(inBounceAddrs($R), fn($e) => isset($sent[$e]) || isset($card[$e])));
            $b = $hit ? inBounceCheck($R, IN_NDR_BY, $iid, $hit) : [];
            $sup = 0; foreach ($hit as $e) if (inSuppress($e, (int) $R['at'], $iid)) $sup++;
            withLock(function () use ($iid, $hit, $b, $R) {
                inRow(['t' => 'ndr', 'iid' => $iid, 'to' => $hit, 'by' => IN_NDR_BY]);
                if ($hit && empty($R['hide'])) inRow(['t' => 'hide', 'iid' => $iid, 'on' => true, 'by' => IN_NDR_BY, 'bounce' => $b]);
            });
            if ($hit) { $n['caught']++; $n['addresses'] += count($hit); $n['suppressed'] += $sup; foreach ($b as $x) if ($x['how'] === 'put on the card') $n['cards']++; }
        }
    }
    $k = 0;
    foreach ($all as $R) if ($k < 6 && inStaff($R) && !is_array($R['rcpt'] ?? null)) { $k++; $n['rcpt']++; if (!inRcpt($R, true)) inRow(['t' => 'rcpt', 'iid' => (string) $R['iid'], 'to' => [], 'cc' => [], 'miss' => 1, 'by' => 'Microsoft']); }
    try { $n += inAutoFile(); } catch (Throwable $e) { error_log('peak desk auto-file: ' . $e->getMessage() . ' @' . $e->getLine()); }   /* 9 Dec */
    return $n;
}

/* ---- Inbox auto-filing (9 Dec 2026: a reply about a step the card has already passed, say "Thank you, I will be there tomorrow" to a
   tour confirmation after the tour happened, should not wait in To answer). Run with the bounce check (inSweep: whenever the
   Inbox or its counts are read). A reply on a card that has moved past the step the email was about (the tour is over, the deposit is
   in, the agreement is signed) is filed: an afile row (by J.A.R.V.I.S., the step and why), a note on the card "... was filed
   automatically", and it leaves To answer for "Filed for you" (the last 30 days; Put back returns it, and it is never filed by itself
   again). A calendar answer (Accepted / Declined / Tentative) that marked its tour files itself too. Never filed: anything with a
   question or new information in it (a ?, a file, more than a few words, asking, changing or cancelling), one somebody claimed or put
   back, one on no card, Matthew's own My leads, our own team's emails. A reply sent from Outlook outside the desk changes nothing here. ---- */
const IN_AF_BY = 'J.A.R.V.I.S.';
const IN_AF_NOTE = 'filed automatically';
/** what their email was about, from the email it answers (via) and the subject: tour | deposit | agreement | welcome | '' */
function inAfTopic(array $R): string {
    $v = is_array($R['via'] ?? null) ? $R['via'] : []; $sj = (string) ($v['subject'] ?? '') . ' ' . (string) ($R['subject'] ?? '');
    if (($v['k'] ?? '') === 'tourmail') return 'tour';
    if (preg_match('/agreement to sign|sponsorship agreement/i', $sj)) return 'agreement';
    if (preg_match('/\bdeposit\b|\binvoice\b|\bpayment\b|\breceipt\b|pay link/i', $sj)) return 'deposit';
    if (preg_match('/your visit to peak|\btour\b/i', $sj)) return 'tour';
    if (preg_match('/\bwelcome\b/i', $sj)) return 'welcome';
    return '';
}
/** their own words are a short thanks or yes: no question, no file (a small picture in a signature aside), nothing asking, changing or new */
function inAfPlain(array $R): bool {
    foreach ((array) ($R['att'] ?? []) as $a) if (!(str_starts_with((string) ($a['type'] ?? ''), 'image/') && (int) ($a['size'] ?? 0) < 40000)) return false;
    $t = (string) ($R['text'] ?? ''); $t = (string) preg_replace('/^\s*(on\b.{0,200}\bwrote:|from:\s|-{2,}\s*original message|_{8,}).*\z/imsu', '', $t);   /* their words only, not the email quoted under them */
    $t = (string) preg_replace('/^\s*>.*$/mu', '', $t); $t = (string) preg_replace('/https?:\/\/\S+|<[^>]*>/u', ' ', $t);
    $t = trim((string) preg_replace('/^\s*(sent from|get outlook for)\b.*$/imu', '', $t));
    if ($t === '' || str_contains($t, '?')) return false;
    if (count(preg_split('/\s+/u', $t) ?: []) > 40) return false;
    if (!preg_match('/\b(thanks?|thank you|thx|got it|received|perfect|great|sounds good|see you|will be there|be there|confirmed|ok|okay|yes|awesome|appreciate)/iu', $t)) return false;   /* an acknowledgement, nothing else */
    return !preg_match('/\b(can|could|would|will|should|do|does|did|is|are)\s+(we|you|i|it|they|there|he|she)\b|\bplease\b|\bneed|\bchange|\breschedul|\bcancel|\bpostpone|\bmove\b|\binstead\b|\bbut\b|\bhowever\b|\bquestion|\bwonder|\blet me know\b|\bcall\b|\bwhat\b|\bwhen\b|\bwhere\b|\bhow\b|\bwhy\b|\bwho\b|\bif\b|\bprice|\bcost|\bdiscount|\bcontract|\bterms\b|\bupdate|\bunfortunately|\bsorry\b|\bnot\b|n[’\']t\b|\bdifferent\b|\bwant|\badd\b|\balso\b|\binterest|\bmore\b|\bnew\b|\bhope\b|\battach|\binstead\b|\blate\b|\bearl(y|ier)\b/iu', $t);
}
/** how far the card has gone past that step: the reason in words, or '' when it has not */
function inAfPast(string $topic, string $w, array $C, int $at): string {
    $id = (string) $C['id']; $now = inNow(); $paid = false; $signed = false; $sent = false;
    if ($w === 'sponsor' && function_exists('dlAll')) foreach (dlAll() as $D) if (($D['id'] ?? '') === $id && empty($D['off'])) { if (!empty($D['pays']) || !empty($D['pay']['paid'])) $paid = true; if (!empty($D['signed'])) $signed = true; }
    if ($w === 'sponsor' && function_exists('ctAll')) foreach (ctAll()['c'] as $c) if (($c['id'] ?? '') === $id) { $st = ctState($c); if (in_array($st, ['signed', 'countersign'], true)) $signed = true; elseif ($st === 'sent') $sent = true; }
    if ((string) ($C['stage'] ?? '') === 'signed') $signed = true;
    if ($topic === 'agreement') return $signed ? 'the agreement is signed' : '';
    if ($topic === 'deposit') return $signed ? 'the agreement is signed' : ($paid ? 'the payment is in' : '');
    if ($topic === 'welcome') return $signed ? 'the agreement is signed' : ($sent ? 'the agreement went out to sign' : '');
    if ($topic === 'tour') {
        $toured = 0; foreach (toursOf($w) as $t) { if ((string) (($t['lead'] ?? '') ?: ($t['id'] ?? '')) !== $id || !okDay((string) ($t['date'] ?? ''))) continue;
            $ts = (int) strtotime($t['date'] . ' ' . (preg_match('/^\d\d:\d\d$/', (string) ($t['time'] ?? '')) ? $t['time'] : '12:00'));
            if ($ts + 3600 <= $now && $ts >= $at - 3 * 86400) $toured = max($toured, $ts); }
        $more = $signed ? ' and the agreement is signed' : ($paid ? ' and the deposit is in' : '');
        if ($toured) return 'the tour was on ' . date('M j', $toured) . $more;
        return $signed ? 'the agreement is signed' : ($paid ? 'the deposit is in' : '');
    }
    return '';
}
/** file what can be filed; ['filed' => n, 'calendar' => n] */
function inAutoFile(): array {
    $n = ['filed' => 0, 'calendar' => 0]; if (!function_exists('recs') || !function_exists('toursOf')) return $n;
    $all = inAll(); $S = inStates($all); $todo = [];
    $tourOf = []; if (function_exists('tmToursAll')) foreach (['sponsor', 'expo'] as $w) foreach (tmToursAll($w) as $t) foreach (array_keys((array) ($t['rsvpk'] ?? [])) as $k) $tourOf[(string) $k] = ['w' => $w, 'id' => (string) (($t['lead'] ?? '') ?: ($t['id'] ?? ''))];
    foreach ($all as $R) {
        $iid = (string) $R['iid']; $x = $S[$iid] ?? null;
        if (!$x || !empty($R['afile']) || !empty($R['afileOff']) || ($x['lane'] ?? 'inbox') === 'me' || inStaff($R)) continue;
        if (function_exists('trRsvpOf') && trRsvpOf((string) ($R['subject'] ?? '')) !== '') {
            if (isset($tourOf[$iid]) && in_array($x['b'], ['open', 'other'], true) && empty($x['claim'])) $todo[] = ['iid' => $iid, 'why' => 'calendar', 'line' => 'a calendar answer: it marked the tour by itself'] + $tourOf[$iid];
            continue;
        }
        $w = (string) ($R['card']['w'] ?? ''); $id = (string) ($R['card']['id'] ?? '');
        if ($x['b'] !== 'open' || ($R['cat'] ?? '') !== 'mail' || !empty($x['claim']) || ($x['how'] ?? '') === 'back' || $id === '' || !in_array($w, ['sponsor', 'expo'], true)) continue;
        $C = recs($w)[$id] ?? null; if (!$C || !empty($C['off'])) continue;
        $topic = inAfTopic($R); if ($topic === '' || !inAfPlain($R)) continue;
        $why = inAfPast($topic, $w, $C, (int) $R['at']); if ($why === '') continue;
        $todo[] = ['iid' => $iid, 'why' => $topic, 'line' => $why, 'w' => $w, 'id' => $id];
    }
    if (!$todo) return $n;
    withLock(function () use ($todo, &$n) {
        $rows = []; $now = time();
        foreach ($todo as $t) {
            $R = inGet($t['iid']); if (!$R || !empty($R['afile']) || !empty($R['afileOff'])) continue;
            inRow(['t' => 'afile', 'iid' => $t['iid'], 'on' => true, 'by' => IN_AF_BY, 'why' => $t['why'], 'line' => $t['line'], 'w' => $t['w'], 'id' => $t['id'], 'note' => IN_AF_NOTE]);
            if ($t['why'] !== 'calendar' && $t['id'] !== '') $rows[$t['w']][] = ['t' => W($t['w'])['T']['note'], 'id' => $t['id'], 'note' => 'Their email “' . (string) $R['subject'] . '” (' . date('M j', (int) $R['at']) . ') was ' . IN_AF_NOTE . ' from the Inbox: ' . $t['line'] . '.', 'by' => IN_AF_BY, 'at' => $now];
            $n[$t['why'] === 'calendar' ? 'calendar' : 'filed']++;
        }
        foreach ($rows as $w => $r) commit($w, $r);
    });
    return $n;
}
/** Put back (a person): out of Filed for you, onto its list as before; never filed by itself again */
function inUnfile(string $iid, string $me): array {
    return withLock(function () use ($iid, $me) {
        $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
        if (empty($R['afile'])) return ['ok' => true, 'dup' => true];
        inRow(['t' => 'afile', 'iid' => $iid, 'on' => false, 'by' => $me]); return ['ok' => true];
    });
}
/** an address on the Peak email sender's do-not-email list as bounced (its own bounce row), unless it is there already; true when added */
function inSuppress(string $e, int $at, string $iid): bool {
    try {
        if (!function_exists('tmLoad') || tmLoad() !== '' || !function_exists('pmLog') || !function_exists('pmSuppressedWhy')) return false;
        if (pmSuppressedWhy($e) !== '') return false;
        return pmLog(['t' => 'bounce', 'to' => $e, 'l' => '', 'at' => $at ?: time(), 'by' => 'Peak desk Inbox', 'ref' => 'inbox:' . $iid]);
    } catch (Throwable $x) { error_log('peak desk bounce: ' . $x->getMessage()); return false; }
}
/** the Inbox's counts: never a My-leads email, nor our own team's answers; Done is the last IN_DONE_DAYS days (doneOld: the rest);
    newer: their older emails in a conversation, inside it, not rows of their own (2 Dec) */
const IN_DONE_DAYS = 30;
function inTally(array $S, ?int $now = null): array {
    $now ??= inNow(); $n = ['open' => 0, 'wait' => 0, 'done' => 0, 'other' => 0, 'removed' => 0, 'doneOld' => 0, 'filed' => 0];
    foreach ($S as $x) {
        if (($x['lane'] ?? 'inbox') === 'me' || $x['b'] === 'ours' || $x['b'] === 'gone' || ($x['b'] === 'done' && ($x['how'] ?? '') === 'newer')) continue;
        if ($x['b'] === 'filed') { if ((int) $x['at'] >= $now - IN_DONE_DAYS * 86400) $n['filed']++; continue; }   /* 9 Dec: Filed for you, the last 30 days */
        if ($x['b'] === 'done' && (int) $x['at'] < $now - IN_DONE_DAYS * 86400) $n['doneOld']++; else $n[$x['b']]++;
    }
    return $n;
}
/** the daily check for a missed lead (11 Dec, `php desk.php inboxmisses`, read only): emails in the shared Inbox (not My leads, not ones
    Matthew sent there himself) that answered no send we knew of, from a domain an automated send went to before they came (free and shared
    mail domains left out). Only the
    date, sender, subject and who claimed or replied; never their words. Newest first. */
function inMisses(): array {
    $S = inSends(); if ($S === null) return ['ok' => false, 'error' => 'The Peak email sender\'s log could not be read here.'];
    $auto = []; foreach ($S as $x) { $d = inDomOf($x['to']); if ($d !== '' && inAutoSend($x)) $auto[$d] = min($auto[$d] ?? PHP_INT_MAX, $x['at']); }
    $all = inAll(); $L = inLanes($all); $o = [];
    foreach ($all as $R) {
        $iid = (string) $R['iid']; $l = $L[$iid] ?? ['lane' => 'inbox', 'why' => ''];
        if (($R['cat'] ?? '') !== 'mail' || $l['lane'] === 'me' || ($l['why'] ?? '') === 'sent' || inStaff($R)) continue;
        /* an answer to a send of its own (their address, or the card it is on, or the domain where a seller's email was the newest) was routed
           knowing what it answered: not a miss. A miss answered nothing we knew of (via none). */
        $v = is_array($R['via'] ?? null) ? $R['via'] : (is_array($l['via'] ?? null) ? $l['via'] : null); if ($v && ($v['k'] ?? 'none') !== 'none') continue;
        $d = inDomOf((string) ($R['from'] ?? '')); if ($d === '' || !isset($auto[$d]) || $auto[$d] >= (int) $R['at']) continue;
        $rep = []; foreach ($R['replies'] ?? [] as $y) if (!empty($y['ok'])) $rep[(string) $y['by']] = 1;
        $o[] = ['date' => date('Y-m-d H:i', (int) $R['at']), 'from' => (string) $R['from'], 'subject' => (string) $R['subject'], 'claimed' => (string) ($R['claim']['by'] ?? ''), 'replied' => array_keys($rep)];
    }
    return ['ok' => true, 'misses' => $o];
}
function inCounts(): array { try { inSweep(); } catch (Throwable $e) { error_log('peak desk sweep: ' . $e->getMessage()); } return inTally(inStates(inAll())); }
/** My leads' lists: To answer, Waiting on them, Done, and Sent to the Inbox (read only, with Bring back) */
function inMyBox(array $x): string { return ($x['b'] ?? '') === 'ours' ? '' : (($x['lane'] ?? '') === 'me' ? (in_array($x['b'], ['open', 'wait', 'done'], true) ? $x['b'] : '') : (($x['lw'] ?? '') === 'sent' ? 'sent' : '')); }
function inMyTally(array $S): array { $n = ['open' => 0, 'wait' => 0, 'done' => 0, 'sent' => 0]; foreach ($S as $x) { $b = inMyBox($x); if ($b !== '') $n[$b]++; } return $n; }
function inMyCounts(): array { return inMyTally(inStates(inAll())); }
/* ---- the expo-only Inbox (2026-12-04, Matthew: "yes build her an expo only inbox", Nneka's expo account) ----
   An expo account sees an email only when it is on an Expo lead's card, or it is in a conversation (inKeys) that is on an Expo lead's card
   and on no sponsor card. Everything else (sponsor emails, emails on no card, Other, Removed) does not exist for it: no row, no count, 404. */
function inExpoIids(array $all): array {
    $K = inKeys($all); $kw = [];
    foreach ($all as $R) { $w = (string) ($R['card']['w'] ?? ''); $k = $K[(string) $R['iid']] ?? ''; if ($k !== '' && ($R['card']['id'] ?? '') !== '' && $w !== '') $kw[$k][$w] = 1; }
    $o = [];
    foreach ($all as $R) {
        $iid = (string) $R['iid']; $k = $K[$iid] ?? ''; $own = ($R['card']['id'] ?? '') !== '' ? (string) ($R['card']['w'] ?? '') : '';
        if ($own === 'expo' || ($own === '' && $k !== '' && !empty($kw[$k]['expo']) && empty($kw[$k]['sponsor']))) $o[$iid] = 1;
    }
    return $o;
}
function inExpoSees(string $iid): bool { return isset(inExpoIids(inAll())[$iid]); }
/** the counts for a role: the expo account's from its own emails only */
function inCountsFor(string $role): array {
    if ($role !== 'expo') return inCounts();
    try { inSweep(); } catch (Throwable $e) { error_log('peak desk sweep: ' . $e->getMessage()); }
    $all = inAll(); return inTally(array_intersect_key(inStates($all), inExpoIids($all)));
}
/** company names (and owners, 2 Dec) for the cards emails are on */
function inNames(array $items): array {
    $want = []; foreach ($items as $R) if (!empty($R['card']['id'])) $want[$R['card']['w']][(string) $R['card']['id']] = 1;
    $o = [];
    foreach ($want as $w => $ids) { sync($w); $q = db()->prepare('SELECT id, name, off, owner FROM company WHERE world = ? AND id = ?'); foreach (array_keys($ids) as $id) { $q->execute([$w, (string) $id]); $x = $q->fetch(); if ($x) $o[$w . ':' . $id] = [(string) $x['name'], (int) $x['off'], (string) $x['owner']]; } }
    return $o;
}
/** the conversation an email is in (2 Dec): every email in it, theirs and our own team's, and every answer from the desk, oldest first.
    $full: with each email's words (opening one); else a short line of each */
function inConv(array $R, array $all, array $K, bool $full): array {
    $k = $K[(string) $R['iid']] ?? ''; $L = $k === '' ? [$R] : array_values(array_filter($all, fn($Y) => ($K[(string) $Y['iid']] ?? '') === $k));
    $o = [];
    foreach ($L as $Y) {
        $t = (string) ($Y['text'] ?? ''); $ours = inStaff($Y);
        $o[] = ['iid' => (string) $Y['iid'], 'at' => (int) $Y['at'], 'who' => $ours ? inStaffWho($Y) : ((string) ($Y['name'] ?? '') !== '' ? (string) $Y['name'] : (string) $Y['from']), 'from' => (string) $Y['from'], 'ours' => $ours, 'how' => $ours ? 'email' : '',
            'subject' => (string) $Y['subject']] + ($full ? ['text' => $t] : ['snip' => mb_strlen($t) > 160 ? rtrim(mb_substr($t, 0, 160)) . '…' : $t]);
        foreach ($Y['replies'] ?? [] as $x) if (!empty($x['ok'])) { $rm = $Y['rmails'][(string) $x['ref']] ?? null; $o[] = ['iid' => '', 'at' => (int) $x['at'], 'who' => (string) $x['by'], 'ours' => true, 'how' => 'desk', 'subject' => ''] + ($full && $rm ? ['text' => (string) ($rm['text'] ?? '')] : []); }
        if (!empty($Y['answered'])) $o[] = ['iid' => '', 'at' => (int) $Y['answered']['at'], 'who' => (string) $Y['answered']['by'], 'ours' => true, 'how' => 'marked', 'subject' => ''];
    }
    usort($o, fn($a, $b) => $a['at'] <=> $b['at']);
    return array_slice($o, -30);
}
/** an email as the page gets it: never where it is in the mailbox (mid, mb, imid), never an attachment's id */
function inOut(array $R, array $names, bool $full, ?array $st = null, bool $owner = false, ?array $all = null): array {
    $o = ['iid' => (string) $R['iid'], 'at' => (int) $R['at'], 'from' => (string) $R['from'], 'name' => (string) $R['name'], 'subject' => (string) $R['subject'], 'cat' => (string) $R['cat'], 'why' => (string) ($R['why'] ?? ''),
        'files' => array_map(fn($a, $i) => ['n' => $a['n'], 'i' => $i, 'dl' => inFileOk($a), 'size' => (int) $a['size']], $R['att'] ?? [], array_keys($R['att'] ?? [])),
        'claim' => null, 'done' => $R['done'] ?? null, 'read' => !empty($R['read']), 'stop' => !empty($R['stop']), 'auto' => !empty($R['auto']),
        'replies' => array_map(fn($x) => ['by' => $x['by'], 'at' => $x['at'], 'ok' => $x['ok'], 'why' => $x['why']] + (isset($x['cc']) ? ['cc' => $x['cc']] : []), $R['replies'] ?? []), 'card' => null, 'rp' => (string) ($R['mid'] ?? '') !== '' || (string) ($R['imid'] ?? '') !== ''];
    if (!empty($R['card']['id'])) { $k = $R['card']['w'] . ':' . $R['card']['id']; $o['card'] = ['w' => (string) $R['card']['w'], 'id' => (string) $R['card']['id'], 'name' => (string) ($names[$k][0] ?? ''), 'off' => !empty($names[$k][1]), 'by' => (string) ($R['card']['by'] ?? ''), 'owner' => (string) ($names[$k][2] ?? '')]; }
    $st ??= inStates(inAll())[(string) $R['iid']] ?? ['b' => 'open', 'how' => '', 'at' => 0];
    $o['box'] = $st['b']; $o['how'] = $st['how']; $o['boxAt'] = (int) $st['at']; if (!empty($st['newer'])) $o['newer'] = $st['newer'];
    $o['claim'] = array_key_exists('claim', $st) ? $st['claim'] : ($R['claim'] ?? null); if (!empty($st['cfrom'])) $o['claimFrom'] = $st['cfrom'];   /* carried over from their earlier email */
    $o['answered'] = !empty($R['answered']) ? ['by' => (string) $R['answered']['by'], 'at' => (int) $R['answered']['at']] : null;
    if (!empty($st['out'])) $o['out'] = $st['out'];   /* 12 Dec: answered later in the conversation, or from Outlook */
    if (!empty($st['staff'])) $o['staff'] = $st['staff'];   /* 2 Dec: our own team answered it by email (Nneka's Reply all) */
    if (inStaff($R)) { $o['ours'] = inStaffWho($R); if (($st['how'] ?? '') === 'staff') { $o['cat'] = 'other'; $o['why'] = 'From Peak’s own team'; } }
    if (!empty($R['ndr'])) $o['ndr'] = ['to' => array_values((array) ($R['ndr']['to'] ?? [])), 'at' => (int) ($R['ndr']['at'] ?? 0)];   /* the bounce check (2 Dec) */
    if (!empty($R['afile'])) $o['afile'] = ['by' => (string) $R['afile']['by'], 'at' => (int) $R['afile']['at'], 'why' => (string) $R['afile']['why'], 'line' => (string) $R['afile']['line']];   /* 9 Dec: Filed for you */
    $o['back'] = $R['back'] ?? null; $o['hide'] = isset($R['hide']) ? ['by' => $R['hide']['by'], 'at' => $R['hide']['at'], 'bounce' => $R['hide']['bounce'] ?? []] : null;
    /* a calendar answer that marked its tour (2026-12-02, tour-mail.php): handled by itself, the Inbox says so */
    if (($R['cat'] ?? '') === 'other' && function_exists('trInboxAns') && ($ta = trInboxAns((string) $R['iid']))) $o['tourAns'] = $ta;
    $t = (string) $R['text'];
    if ($full) $o['fwds'] = array_values(array_filter((array) ($R['fwds'] ?? []), fn($x) => !empty($x['ok'])));   /* Forward (2026-12-08): who sent it on */
    if ($full) $o['text'] = $t; else $o['preview'] = mb_strlen($t) > 220 ? rtrim(mb_substr($t, 0, 220)) . '…' : $t;
    /* sent from My leads (2026-11-24): who to, when, with his note; everyone sees it on the Inbox */
    if (!empty($st['rel'])) $o['sentIn'] = ['by' => (string) $st['rel']['by'], 'to' => (string) $st['rel']['to'], 'note' => (string) $st['rel']['note'], 'at' => (int) $st['rel']['at']];
    if ($owner) {
        $all ??= inAll(); $L = inLanes($all)[(string) $R['iid']] ?? null; $v = $L['via'] ?? null;
        $o['lane'] = (string) ($st['lane'] ?? 'inbox'); $o['laneWhy'] = (string) ($L['why'] ?? ''); if (!empty($L['held'])) $o['held'] = (string) $L['held'];
        $o['via'] = $v ? ['k' => (string) $v['k'], 'by' => (string) $v['by'], 'at' => (int) $v['at'], 'subject' => (string) $v['subject'], 'l' => (string) $v['l'], 'how' => (string) $v['how'], 'to' => (string) ($v['to'] ?? '')] + (!empty($v['for']) ? ['for' => (string) $v['for']] : []) : null;
        $o['mine'] = inMyBox($st ?? []);
        $o['ev'] = array_map(fn($e) => ['t' => $e['t'], 'to' => (string) ($e['to'] ?? ''), 'note' => (string) ($e['note'] ?? ''), 'by' => (string) $e['by'], 'at' => (int) $e['at']], $L['ev'] ?? []);
        $oc = []; foreach ($all as $Y) if (in_array((string) $Y['iid'], $L['thread'] ?? [(string) $R['iid']], true)) foreach ($Y['outcomes'] ?? [] as $x) $oc[] = $x;
        usort($oc, fn($a, $b) => $a['at'] <=> $b['at']); $o['outcomes'] = $oc;
    }
    return $o;
}
/** the list for the page: f = open | wait | done | other | removed | all; newest first, at most 300; each with its list (box) and why.
    2 Dec: each carries its conversation (conv: every email in it and every answer, short) and head (the newest of theirs: the row the page
    shows; their older emails are inside it). Done is the last IN_DONE_DAYS days unless old (Show older); nothing is ever deleted. Our own
    team's emails are inside their conversations, never rows of their own. */
function inList(string $f, string $me, bool $old = false, string $role = 'seller'): array {
    try { inSweep(); } catch (Throwable $e) { error_log('peak desk sweep: ' . $e->getMessage()); }
    $all = inAll(); $S = inStates($all); $K = inKeys($all); $cut = inNow() - IN_DONE_DAYS * 86400;
    /* the expo account (4 Dec): its own emails only, the states and conversations still worked out from the whole Inbox */
    if ($role === 'expo') { $X = inExpoIids($all); $all = array_values(array_filter($all, fn($R) => isset($X[(string) $R['iid']]))); $S = array_intersect_key($S, $X); }
    $n = inTally($S);
    /* 7 Dec 2026 (Matthew: "Inbox like Gmail"): the folders down the left. Besides the lists above: taken (the ones you hold, still to
       answer or waiting), bounces (the undeliverable notices, the ones the bounce check took off too), expo (on an Expo lead's card or in
       an expo conversation; not for the expo account, whose Inbox is all expo) and sent (emails on no card answered from the desk; the
       page adds every desk email from the cards it can see). Same rules as before: Matthew's own lane never here, the claim lock, expo only. */
    $f = in_array($f, ['open', 'wait', 'done', 'other', 'removed', 'all', 'taken', 'bounces', 'expo', 'sent', 'filed'], true) ? $f : 'open';
    if ($f === 'expo' && $role === 'expo') $f = 'all';
    $XI = $f === 'expo' ? inExpoIids($all) : [];
    $items = array_slice(array_values(array_filter($all, function ($R) use ($S, $f, $old, $cut, $me, $XI) {
        $x = $S[$R['iid']]; if (($x['lane'] ?? 'inbox') === 'me' || $x['b'] === 'ours') return false;
        if ($f === 'all') return $x['b'] !== 'removed' && $x['b'] !== 'gone';
        if ($f === 'taken') return in_array($x['b'], ['open', 'wait'], true) && strcasecmp((string) ($x['claim']['by'] ?? ''), $me) === 0;
        if ($f === 'bounces') return inIsNdr($R) && $x['b'] !== 'removed';
        if ($f === 'expo') return isset($XI[(string) $R['iid']]) && $x['b'] !== 'removed' && $x['b'] !== 'gone';
        if ($f === 'sent') return empty($R['card']['id']) && (bool) array_filter($R['replies'] ?? [], fn($y) => !empty($y['ok']));
        return $x['b'] === $f && (!in_array($f, ['done', 'filed'], true) || $old || (int) $x['at'] >= $cut);
    })), 0, 300);
    if ($f === 'sent') usort($items, fn($a, $b) => inReplyAt($b) <=> inReplyAt($a));
    $mine = 0; foreach ($all as $R) { $x = $S[$R['iid']] ?? null; if (!$x || ($x['lane'] ?? 'inbox') === 'me' || $x['b'] === 'ours') continue;
        if (in_array($x['b'], ['open', 'wait'], true) && strcasecmp((string) ($x['claim']['by'] ?? ''), $me) === 0) $mine++; }
    $n['taken'] = $mine;
    $names = inNames($items);
    /* 6 Dec: how many business days an unanswered one has waited (unScan's own reckoning) */
    $WB = []; if (array_filter($items, fn($R) => ($S[$R['iid']]['b'] ?? '') === 'open')) { try { $WB = inWaiting(inNow(), $all); } catch (Throwable $e) { error_log('peak desk waiting: ' . $e->getMessage()); } }
    $out = array_map(function ($R) use ($names, $S, $me, $all, $K, $WB) {
        $o = inOut($R, $names, false, $S[$R['iid']], inIsTeam($me));
        if (($WB[(string) $R['iid']]['n'] ?? 0) > 0) $o['waitBd'] = (int) $WB[(string) $R['iid']]['n'];
        $o['head'] = ($S[$R['iid']]['how'] ?? '') !== 'newer'; $o['conv'] = ($K[(string) $R['iid']] ?? '') !== '' ? inConv($R, $all, $K, false) : [];
        return $o;
    }, $items);
    return ['ok' => true, 'f' => $f, 'counts' => $n, 'wait' => IN_WAIT_DAYS, 'doneDays' => IN_DONE_DAYS, 'old' => $old, 'items' => $out] + ($f === 'sent' ? ['composed' => inComposed($me, $role)] : []) + [ 'mailbox' => defined('TM_ORGANIZER') ? TM_ORGANIZER : 'partnerships@peakpickleball.us'];
}
/** My leads (Matthew only): f = open | wait | done | sent; each with what it answered, his Outcome lines and every Send to the Inbox */
function inMyList(string $f, string $me): array {
    if (!inIsTeam($me)) return ['ok' => false, 'error' => 'My leads is Matthew’s and Claire’s.', 'code' => 403];
    $all = inAll(); $S = inStates($all); $n = inMyTally($S);
    $f = in_array($f, ['open', 'wait', 'done', 'sent'], true) ? $f : 'open';
    $items = array_slice(array_values(array_filter($all, fn($R) => inMyBox($S[$R['iid']]) === $f)), 0, 300);
    $names = inNames($items);
    return ['ok' => true, 'f' => $f, 'counts' => $n, 'wait' => IN_WAIT_DAYS, 'items' => array_map(fn($R) => inOut($R, $names, false, $S[$R['iid']], true, $all), $items), 'people' => inPeople(), 'outcomes' => IN_OUTCOMES,
        'mailbox' => defined('TM_ORGANIZER') ? TM_ORGANIZER : 'partnerships@peakpickleball.us'];
}
/** a seller (not Claude Check) opening it marks it read in Peak Partnerships, once; nothing is moved or deleted */
function inOpen(string $iid, string $me, bool $act, string $role = 'seller'): array {
    $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
    if ($act && empty($R['read'])) {
        try { $b = inBox($R); if ($b !== '') { [$s] = pmGraph('PATCH', $b . '/messages/' . rawurlencode((string) $R['mid']), ['isRead' => true]); if ($s === 200) inRow(['t' => 'read', 'iid' => $iid, 'by' => $me]); } }
        catch (Throwable $e) { error_log('peak desk inbox read: ' . $e->getMessage()); }
    }
    $all = inAll(); $K = inKeys($all); $o = inOut($R, inNames([$R]), true, inStates($all)[$iid] ?? null, inIsTeam($me));
    if ($role === 'expo') { $X = inExpoIids($all); $all = array_values(array_filter($all, fn($Y) => isset($X[(string) $Y['iid']]))); }   /* 4 Dec: none of a sponsor's emails in the conversation */
    $o['conv'] = ($K[$iid] ?? '') !== '' ? inConv($R, $all, $K, true) : [];   /* 2 Dec: the whole conversation, theirs and ours */
    $o['fcap'] = inFwdCap();   /* Forward (8 Dec .2): how much its files may weigh together */
    if (($R['cat'] ?? '') === 'mail' && $o['rp']) $o['others'] = inOthers($R, $act);   /* Reply all (2026-11-26): who else it went to */
    return ['ok' => true, 'item' => $o];
}
/* ---- Reply all (2026-11-26, Matthew: "add the reply all option to the desk just in case more people do it"). The others on their email's
   To and Cc, looked up from Microsoft with the message's id (the Inbox never kept them) the first time it is opened or answered, then kept
   (an rcpt row). Never ours: Peak Partnerships, any @peakpickleball.us address, the sending mailbox, nor any desk person's own reply
   address; nor the sender themself. Only offered when the Peak email sender here can send a Cc (pmCcList). ---- */
function inRcpt(array $R, bool $keep = true): ?array {
    if (is_array($R['rcpt'] ?? null)) return $R['rcpt'];
    try {
        $b = inBox($R); if ($b === '') return null;
        [$s, $j] = pmGraph('GET', $b . '/messages/' . rawurlencode((string) $R['mid']) . '?$select=toRecipients,ccRecipients');
        if ($s !== 200) return null;
        $pick = fn($L) => array_values(array_slice(array_filter(array_map(fn($x) => ['address' => strtolower(trim((string) ($x['emailAddress']['address'] ?? ''))), 'name' => clean($x['emailAddress']['name'] ?? '', 80)], is_array($L) ? $L : []), fn($x) => filter_var($x['address'], FILTER_VALIDATE_EMAIL)), 0, 40));
        $o = ['to' => $pick($j['toRecipients'] ?? []), 'cc' => $pick($j['ccRecipients'] ?? [])];
        if ($keep) inRow(['t' => 'rcpt', 'iid' => (string) $R['iid'], 'to' => $o['to'], 'cc' => $o['cc'], 'by' => 'Microsoft']);
        return $o;
    } catch (Throwable $e) { error_log('peak desk inbox rcpt: ' . $e->getMessage()); return null; }
}
function inOurs(string $e): bool {
    $e = strtolower(trim($e)); if (preg_match('/@(.+\.)?peakpickleball\.us$/', $e)) return true;
    if (defined('TM_ORGANIZER') && $e === strtolower(TM_ORGANIZER)) return true;
    try { if (function_exists('pmFrom') && tmLoad() === '' && $e === strtolower((string) (pmFrom()['email'] ?? ''))) return true; } catch (Throwable $e2) {}
    foreach (jread('people-settings.json', []) as $p) if (is_array($p) && $e !== '' && strtolower(trim((string) ($p['replyto'] ?? ''))) === $e) return true;
    return false;
}
/** the others a Reply all copies: [['email', 'name']] (none when the sender here can't send a Cc) */
function inOthers(array $R, bool $keep = true): array {
    if (!function_exists('tmLoad') || tmLoad() !== '' || !function_exists('pmCcList')) return [];   /* the sender's code loads on first use */
    $X = inRcpt($R, $keep); if (!$X) return [];
    $from = strtolower((string) $R['from']); $o = [];
    foreach (array_merge($X['to'], $X['cc']) as $x) { $a = strtolower((string) ($x['address'] ?? '')); if ($a === '' || $a === $from || isset($o[$a]) || inOurs($a)) continue; $o[$a] = ['email' => $a, 'name' => (string) ($x['name'] ?? '')]; }
    return array_values(array_slice($o, 0, 20));
}
/** Reply all: the others, each checked as the reply itself is (Don't contact, the do-not-email list): [cc for pmCcList, [[email, why]] left off] */
function inCcFor(array $R, ?array $C): array {
    $cc = []; $off = [];
    foreach (inOthers($R) as $x) { $no = dmMayGet($C ?? ['dnc' => []], $x['email']); if ($no !== '') $off[] = ['email' => $x['email'], 'why' => $no]; else $cc[] = ['address' => $x['email'], 'name' => $x['name']]; }
    return [$cc, $off];
}
/** the Graph path of the mailbox an email is in, when it is Peak Partnerships and the sender's code is here ('' otherwise) */
function inBox(array $R): string {
    if (!function_exists('tmLoad') || tmLoad() !== '' || (string) ($R['mid'] ?? '') === '' || !preg_match('#^[A-Za-z0-9+/=_-]{1,400}$#D', (string) $R['mid'])) return '';
    $F = pmFrom(); return !empty($F['shared']) && strtolower((string) $R['mb']) === strtolower((string) $F['email']) ? (string) $F['base'] : '';
}
function inFileOk(array $a): bool { return (string) ($a['id'] ?? '') !== '' && ($a['kind'] ?? '') === '#microsoft.graph.fileAttachment' && (int) ($a['size'] ?? 0) > 0 && (int) $a['size'] <= IN_FILE_MAX; }
/** one attachment, through the server: only a plain file, at most 15 MB, always as a download (never shown in the page) */
function inFile(string $iid, int $n): void {
    $R = inGet($iid); $a = $R['att'][$n] ?? null;
    if (!$R || !$a) fail('No such file.', 404);
    if (!inFileOk($a)) fail('This one opens in Outlook only (Matthew).', 409);
    $b = inBox($R); if ($b === '') fail('The mailbox can’t be reached from the desk right now. It opens in Outlook (Matthew).', 409);
    [$s, $j] = pmGraph('GET', $b . '/messages/' . rawurlencode((string) $R['mid']) . '/attachments/' . rawurlencode((string) $a['id']));
    $bytes = $s === 200 && is_string($j['contentBytes'] ?? null) ? base64_decode((string) $j['contentBytes'], true) : false;
    if ($bytes === false || $bytes === '') fail('Microsoft did not give the file just now. Try again, or open it in Outlook (Matthew).', 502);
    $nm = trim((string) preg_replace('/[\x00-\x1F\x7F"\\\\\/:*?<>|]+/', '_', (string) $a['n'])) ?: 'attachment';
    $ascii = (string) preg_replace('/[^\x20-\x7E]/', '_', $nm);
    header('Content-Type: application/octet-stream'); header('X-Content-Type-Options: nosniff'); header("Content-Security-Policy: default-src 'none'; sandbox");
    header('Content-Disposition: attachment; filename="' . $ascii . '"; filename*=UTF-8\'\'' . rawurlencode($nm)); header('Content-Length: ' . strlen($bytes)); header('Cache-Control: private, no-store');
    echo $bytes; exit;
}
/** the claim lock (2026-11-23): who is answering it, and what someone else is told */
function inLockMsg(string $by): string { $f = strtok($by, ' ') ?: $by; return $by . ' is answering this. Ask ' . (strcasecmp($f, 'Matthew') === 0 ? 'Matthew' : $by . ' or Matthew') . ' to release it.'; }
function inLocked(?array $c, string $me): bool { return $c !== null && (string) ($c['by'] ?? '') !== $me; }
/** a card's email to $to: the newest Inbox email from that address still To answer or Waiting on them (not Done), when someone else has it
    claimed (else null) */
function inLockFor(string $to, string $me): ?array {
    $to = strtolower(trim($to)); if ($to === '') return null; $all = inAll(); $S = inStates($all);
    foreach ($all as $R) if (in_array($S[$R['iid']]['b'], ['open', 'wait'], true) && strtolower(trim((string) $R['from'])) === $to) {
        $c = $S[$R['iid']]['claim'] ?? null;
        if (($S[$R['iid']]['lane'] ?? '') === 'me') $c = ['by' => IN_OWNER, 'at' => (int) $R['at']];   /* one of Matthew's My leads (2026-11-24): his, claimed or not */
        return inLocked($c, $me) ? ['iid' => (string) $R['iid'], 'claim' => $c] : null;
    }
    return null;
}
/** Claim / Unclaim: a claim someone else holds is theirs; an admin may release it, or take it over (take: true) */
function inClaim(string $iid, bool $on, string $me, string $role = 'seller', bool $take = false): array {
    return withLock(function () use ($iid, $on, $me, $role, $take) {
        $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
        $c = inClaimOf($iid); $adm = $role === 'admin';   /* its own claim or one carried over (2026-11-24) */
        if (inLocked($c, $me) && (!$adm || ($on && !$take))) return ['ok' => false, 'error' => inLockMsg((string) $c['by']), 'code' => 409, 'claim' => $c];
        if ((bool) $c === $on && (!$c || $c['by'] === $me)) return ['ok' => true, 'same' => true];
        inRow(['t' => 'claim', 'iid' => $iid, 'on' => $on, 'by' => $me]); return ['ok' => true];
    });
}
function inDone(string $iid, bool $on, string $me): array {
    return withLock(function () use ($iid, $on, $me) {
        $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
        if ((bool) ($R['done'] ?? null) !== $on) inRow(['t' => 'done', 'iid' => $iid, 'on' => $on, 'by' => $me]);
        return ['ok' => true];
    });
}
/** Back to To answer (2026-11-23): we replied, but still owe them something (or an auto-closed or superseded one wants answering after all).
    A reply after it moves it to Waiting again; their newer email in the thread takes over as before. */
function inBack(string $iid, string $me): array {
    return withLock(function () use ($iid, $me) {
        $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
        if (($R['cat'] ?? '') === 'other') return ['ok' => false, 'error' => 'This one is under Other: there is nothing to answer.', 'code' => 400];
        if (!empty($R['done'])) inRow(['t' => 'done', 'iid' => $iid, 'on' => false, 'by' => $me]);
        $all = inAll(); if ((inStates($all)[$iid]['b'] ?? '') !== 'open') inRow(['t' => 'back', 'iid' => $iid, 'by' => $me]);
        return ['ok' => true];
    });
}
/** Mark as answered (2026-11-24, Matthew): one answered outside the desk (Outlook, a phone, a call). From To answer it goes to Waiting on them,
    as a desk reply would (an answered row); it cancels a Back to To answer before it. The claim lock holds: someone else's claim means only
    they or an admin mark it. Nobody's claim: it claims it for the one who marks it (as a reply does), and Undo (on: false) releases that again. */
function inAnswered(string $iid, bool $on, string $me, string $role = 'seller'): array {
    return withLock(function () use ($iid, $on, $me, $role) {
        $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
        if (($R['cat'] ?? '') === 'other') return ['ok' => false, 'error' => 'This one is under Other: there is nothing to answer.', 'code' => 400];
        $st = inStates(inAll())[$iid] ?? ['b' => 'open', 'claim' => null]; $c = $st['claim'] ?? null;
        if (inLocked($c, $me) && $role !== 'admin') return ['ok' => false, 'error' => inLockMsg((string) $c['by']), 'code' => 409, 'claim' => $c];
        if (!$on) {
            $A = $R['answered'] ?? null; if (!$A) return ['ok' => true, 'same' => true];
            inRow(['t' => 'answered', 'iid' => $iid, 'on' => false, 'by' => $me]);
            if (!empty($A['claimed']) && !empty($R['cx']) && (string) ($R['claim']['by'] ?? '') === (string) $A['by']) inRow(['t' => 'claim', 'iid' => $iid, 'on' => false, 'by' => $me]);
            return ['ok' => true];
        }
        if ($st['b'] !== 'open') return $st['b'] === 'wait' && !empty($R['answered']) ? ['ok' => true, 'same' => true] : ['ok' => false, 'error' => 'Only an email under To answer can be marked answered.', 'code' => 400];
        if (!$c) inRow(['t' => 'claim', 'iid' => $iid, 'on' => true, 'by' => $me]);
        inRow(['t' => 'answered', 'iid' => $iid, 'on' => true, 'by' => $me] + (!$c ? ['claimed' => true] : []));
        return ['ok' => true];
    });
}
/** 7 Dec (Matthew: "in my sent mail it shows i responded 11 on sat ... yes build it"): a reply he sends from his own Outlook (not the desk, not
    Peak Partnerships) never reached the desk, so the email stayed under To answer. The Peak email sender reads his Sent Items and hands over
    [['to' => [addresses], 'at' => when] ...]; an email still under To answer from one of those addresses, that came in before that send, is
    marked answered for him, as Mark as answered does (someone else's claim stays theirs). Answers how many were marked. */
function inOutlookAnswered(array $sends, string $by = IN_OWNER): int {
    $last = []; foreach ($sends as $x) foreach ((array) ($x['to'] ?? []) as $e) { $e = strtolower(trim((string) $e)); if ($e !== '') $last[$e] = max($last[$e] ?? 0, (int) ($x['at'] ?? 0)); }
    if (!$last) return 0;
    $n = 0; $all = inAll(); $S = inStates($all);
    foreach ($all as $R) {
        $iid = (string) $R['iid']; if (($S[$iid]['b'] ?? '') !== 'open' || ($R['cat'] ?? '') === 'other') continue;
        $f = strtolower(trim((string) ($R['from'] ?? ''))); if ($f === '' || ($last[$f] ?? 0) <= (int) ($R['at'] ?? 0)) continue;
        $r = inAnswered($iid, true, $by, 'admin'); if (!empty($r['ok']) && empty($r['same'])) $n++;
    }
    return $n;
}
/** the addresses a bounce notice names (not Peak's own) */
function inBounceAddrs(array $R): array {
    preg_match_all('/[A-Za-z0-9._%+\'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/', (string) ($R['text'] ?? '') . ' ' . (string) ($R['subject'] ?? ''), $m);
    return array_values(array_filter(array_unique(array_map('strtolower', $m[0])), fn($e) => !preg_match('/@(.+\.)?peakpickleball\.us$/', $e) && $e !== strtolower((string) $R['from'])));
}
/** a bounce, before it is removed from Other: is it on the card of the company that address belongs to (a touch "email, bounced", as the
    Peak email sender puts it there)? If a card has the address and not the bounce, it is put on (deskBounced, once); if no card has the
    address, nothing is lost: the notice stays in inbox.log, the hide row says so, and Removed lists it. [[to, w, id, name, how]] with how
    'on card' | 'put on the card' | 'no card' */
function inBounceCheck(array $R, string $me, string $iid, ?array $addrs = null): array {
    $o = [];
    foreach ($addrs ?? inBounceAddrs($R) as $e) {
        $hit = null;
        foreach (['sponsor', 'expo'] as $w) { foreach (recs($w) as $C) {
            if (!empty($C['off'])) continue;
            $bounced = false; foreach ($C['touches'] ?? [] as $t) if (($t['out'] ?? '') === 'bounced' && strtolower((string) ($t['to'] ?? '')) === $e) $bounced = true;
            if ($bounced || in_array($e, recEmails($C), true)) { $hit = [$w, $C, $bounced]; if ($bounced) break 2; }
        } }
        if (!$hit) { $o[] = ['to' => $e, 'w' => '', 'id' => '', 'name' => '', 'how' => 'no card']; continue; }
        [$w, $C, $bounced] = $hit;
        if (!$bounced) { $x = deskBounced($w, (string) $C['id'], $e, $me === IN_NDR_BY ? 'found in the Inbox by the bounce check' : 'the notice in the Inbox, removed by ' . $me, 'Peak email', 'inbox-bounce:' . $iid . ':' . substr(sha1($e), 0, 8)); if (empty($x['ok'])) { $o[] = ['to' => $e, 'w' => '', 'id' => '', 'name' => '', 'how' => 'no card']; continue; } }
        $o[] = ['to' => $e, 'w' => $w, 'id' => (string) $C['id'], 'name' => (string) $C['name'], 'how' => $bounced ? 'on card' : 'put on the card'];
    }
    return $o;
}
/** Remove (2026-11-23): take a notice, bounce or auto-reply off Other (a hide row; on: false puts it back). Never deleted from the log. */
function inHide(string $iid, bool $on, string $me): array {
    $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
    if (($R['cat'] ?? '') !== 'other' && (inStates(inAll())[$iid]['how'] ?? '') !== 'staff') return ['ok' => false, 'error' => 'Only the ones under Other can be removed.', 'code' => 400];
    if ((bool) ($R['hide'] ?? null) === $on) return ['ok' => true, 'same' => true, 'bounce' => $R['hide']['bounce'] ?? []];
    $b = $on && ($R['why'] ?? '') === 'bounce' ? inBounceCheck($R, $me, $iid) : [];
    withLock(fn() => inRow(['t' => 'hide', 'iid' => $iid, 'on' => $on, 'by' => $me] + ($b ? ['bounce' => $b] : [])));
    return ['ok' => true, 'bounce' => $b];
}
/** the email as a card shows one of their emails (deskMailIn's shape, mid and mailbox kept on the server for Reply) */
function inMail(array $R): array {
    return ['from' => (string) $R['from'], 'name' => (string) $R['name'], 'subject' => (string) $R['subject'], 'at' => (int) $R['at'], 'text' => (string) $R['text'], 'files' => array_map(fn($a) => (string) $a['n'], $R['att'] ?? []),
        'mid' => (string) ($R['mid'] ?? ''), 'mb' => (string) ($R['mb'] ?? ''), 'imid' => (string) ($R['imid'] ?? '')] + (!empty($R['auto']) ? ['auto' => 1] : []);
}
/** Attach to a company: their email on that card as a touch (as a matched reply is: by "Peak email", a follow-up today), once; no alert */
function inAttach(string $iid, string $w, string $id, string $me): array {
    $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
    if (!in_array($w, ['sponsor', 'expo'], true)) return ['ok' => false, 'error' => 'Pick a company.', 'code' => 400];
    $C = recs($w)[$id] ?? null; if (!$C || !empty($C['off'])) return ['ok' => false, 'error' => 'Pick a company that is on the desk.', 'code' => 404];
    $r = deskReplied($w, $id, (string) ($R['name'] !== '' ? $R['name'] : $R['from']), '“' . $R['subject'] . '” (put on this card from the Inbox by ' . $me . ')', 'Peak email', 'inbox:' . $iid, false, inMail($R), false);
    if (empty($r['ok'])) return $r;
    if (($R['card']['w'] ?? '') !== $w || ($R['card']['id'] ?? '') !== $id) inRow(['t' => 'attach', 'iid' => $iid, 'w' => $w, 'id' => $id, 'by' => $me]);
    return ['ok' => true, 'w' => $w, 'id' => $id, 'name' => (string) $C['name'], 'dup' => !empty($r['dup'])];
}
/** Reply from the Inbox: from Peak Partnerships with the seller's own signature, in the same thread (pmReplySend through pmDeskSend). On an
    email that is on a card it goes as a desk email on that card (logged there as a touch, "answering their email"); otherwise on the Inbox
    only. Someone else's claim is a lock (2026-11-23): only an admin gets past it, with take: true. The one who replies takes the claim. */
function inReply(string $iid, array $b, string $me, string $role = 'seller'): array {
    $R = inGet($iid); if (!$R) return ['ok' => false, 'error' => 'No such email.', 'code' => 404];
    if (!dmConf()['on']) return ['ok' => false, 'error' => 'Desk emails are off. They turn on once Matthew says go.', 'code' => 400];
    $c = inClaimOf($iid); if (inLocked($c, $me) && !($role === 'admin' && !empty($b['take']))) return ['ok' => false, 'error' => inLockMsg((string) $c['by']), 'code' => 409, 'claim' => $c];
    if ((string) ($R['mid'] ?? '') === '' && (string) ($R['imid'] ?? '') === '') return ['ok' => false, 'error' => 'This one can’t be answered from the desk.', 'code' => 400];
    $d = dmIn(['to' => $R['from']] + $b);   /* always to the person who wrote, whatever the request says (29 Nov review) */ if (isset($d['error'])) return ['ok' => false, 'error' => $d['error'], 'code' => 400];
    $mb = tmMailbox(); if (!$mb['ok']) return ['ok' => false, 'error' => 'It can\'t send right now: ' . $mb['why'] . '.', 'code' => 400];
    $re = ['k' => '', 'mid' => (string) $R['mid'], 'mb' => (string) $R['mb'], 'imid' => (string) $R['imid'], 'from' => (string) $R['from'], 'subject' => (string) $R['subject']];
    unset($d['re']);
    $card = !empty($R['card']['id']) ? $R['card'] : null; $C = $card ? (recs((string) $card['w'])[(string) $card['id']] ?? null) : null;
    if ($C && !empty($C['off'])) $C = null;
    if (!$c || inLocked($c, $me)) inRow(['t' => 'claim', 'iid' => $iid, 'on' => true, 'by' => $me]);
    /* Reply all (2026-11-26): all: true copies the others on their email (checked one by one; one that may not be emailed is left off) */
    [$cc, $ccOff] = !empty($b['all']) ? inCcFor($R, $C) : [[], []];
    $ccNote = fn(array $x) => array_merge($ccOff, array_map(fn($y) => ['email' => (string) $y['address'], 'why' => (string) $y['why']], (array) ($x['ccOff'] ?? [])));
    if ($C) {
        $w = (string) $card['w'];
        $no = dmMayGet($C, $d['to']); if ($no !== '') return ['ok' => false, 'error' => 'Not sent: ' . $no . '.', 'code' => 400];
        if ($d['book'] && !bkConf()['on']) return ['ok' => false, 'error' => 'Booking links are off, so the booking link would not work. Take {book} out.', 'code' => 400];
        $mine = dmMine($me); $ref = 'dm' . bin2hex(random_bytes(5)); $id = (string) $C['id'];
        withLock(fn() => commit($w, [['t' => W($w)['T']['dmail'], 'id' => $id, 'ref' => $ref, 'sig' => $mine['sig'], 'replyto' => $mine['replyto'], 'by' => $me, 'at' => time()] + ['re' => $re] + ($cc ? ['cc' => $cc] : []) + $d]));
        $x = dmDeliver($w, $id, $ref, $me); $off = $ccNote($x);
        inRow(['t' => 'reply', 'iid' => $iid, 'ref' => $ref, 'ok' => in_array($x['state'] ?? '', ['sent', 'dup'], true), 'why' => (string) ($x['why'] ?? ''), 'to' => $d['to'], 'w' => $w, 'id' => $id, 'by' => $me]
            + (!empty($x['cc']) ? ['cc' => implode(', ', $x['cc'])] : []) + ($off ? ['ccOff' => implode(', ', array_column($off, 'email'))] : []));
        return ['ok' => true, 'ref' => $ref, 'card' => ['w' => $w, 'id' => $id, 'name' => (string) $C['name']], 'ccOff' => $off] + $x + ['cc' => []];
    }
    $no = dmMayGet(['dnc' => []], $d['to']); if ($no !== '') return ['ok' => false, 'error' => 'Not sent: ' . $no . '.', 'code' => 400];
    if ($d['book']) return ['ok' => false, 'error' => 'A booking link needs a company: use Attach to a company first, then reply.', 'code' => 400];
    $mine = dmMine($me); $ref = 'dm' . bin2hex(random_bytes(5));
    inRow(['t' => 'rmail', 'iid' => $iid, 'ref' => $ref, 'to' => $d['to'], 'name' => $d['name'], 'subject' => $d['subject'], 'text' => $d['text'], 'sig' => $mine['sig'], 'replyto' => $mine['replyto'], 'by' => $me]);
    $m = dmCompose($d + ['sig' => $mine['sig']], $ref);
    if (deskCalLink($m['subject'], $m['text'], $m['html'])) { inRow(['t' => 'reply', 'iid' => $iid, 'ref' => $ref, 'ok' => false, 'why' => 'it has a private calendar link in it', 'to' => $d['to'], 'by' => $me]); return ['ok' => false, 'error' => DESK_CALLINK_WHY, 'code' => 400]; }   /* 4 Dec */
    $x = pmDeskSend(['ref' => $ref, 'to' => $d['to'], 'name' => $d['name'], 'subject' => $m['subject'], 'text' => $m['text'], 'html' => $m['html'], 'replyTo' => $mine['replyto'], 'replyName' => $me,
        'w' => '', 'org' => '', 'company' => '', 'by' => $me, 'reply' => $re] + ($cc ? ['cc' => $cc] : []));
    $ok = !empty($x['ok']); $off = $ccNote($x); $sentCc = $ok ? (array) ($x['cc'] ?? []) : [];
    inRow(['t' => 'reply', 'iid' => $iid, 'ref' => $ref, 'ok' => $ok, 'why' => $ok ? '' : (string) ($x['why'] ?? 'it did not send'), 'to' => $d['to'], 'by' => $me]
        + ($sentCc ? ['cc' => implode(', ', $sentCc)] : []) + ($off ? ['ccOff' => implode(', ', array_column($off, 'email'))] : []));
    return ['ok' => true, 'ref' => $ref, 'state' => $ok ? (!empty($x['dup']) ? 'dup' : 'sent') : 'failed', 'why' => $ok ? '' : (string) ($x['why'] ?? 'it did not send'), 'to' => $d['to'], 'cc' => $sentCc, 'ccOff' => $off];
}

/* ---- Compose and Forward (2026-12-08, Matthew). Compose: a new email from the Inbox, to anyone. Forward: one of the Inbox's emails, with
   "Fwd: <subject>", sent on with the person's own words above it. Both go the way a Reply goes: from Peak Partnerships (pmFrom, the shared
   mailbox the Inbox reads; Mine's folders too, as Mine's Reply does) through the Peak email sender's pmDeskSend, signed with the sender's own
   signature, their reply address as Reply-To when they set one, every link counted, the Don't contact and do-not-email checks, never a
   private calendar link, and the claim lock (desk.php: someone else answering that address's open email means only an admin, taking it over).
     - To an address on a company's card (an active card this person can see): a desk email on that card, as Write an email makes (a dmail
       row, dmDeliver): logged on the card as a touch ("Emailed" / "Forwarded"), which moves the stage, sets the owner when nobody has it and
       clears or sets the follow-up as any email touch does. Shown in Sent from the card.
     - To any other address: sent with no card and kept in compose.log (cmail rows), shown in Sent. Never a touch on any card: forwarding to
       a colleague is not an interaction with the company. A booking link needs a company, as a Reply with no card.
   Forward: the email forwarded is quoted below the signature (From, Date, Subject and To, then their words, from the Inbox's own copy, not
   the page's). Its attachments go with it (2026-12-08.2): all of them unless the person took one off (its chip's x), as many as fit in
   one email (Microsoft's MIME sendMail: about 2 MB of files, PM_ATT_MAX); the rest are named in the quote as not attached and stay on
   the email in the Inbox. Only that email's own files, fetched by the server from the mailbox by its own list (the page sends which of
   them to keep, by number, never a file or a path), and only for an email this person may see (desk.php: My leads, the expo account). The forwarded email gets a fwd row (who sent it on, to whom, when). One forwarded from
   Matthew's My leads stays as private as it was: its cmail is for Matthew and Claire only, and a card's copy is hidden as his replies are.
   Nothing is sent but by the person pressing Send (the page asks once more); J.A.R.V.I.S. never sends one (desk.php as refuses). ---- */
const IN_COMPOSE_LOG = 'compose.log';
/** the active card this person may see with that address: [w, card] or null (the expo account: Expo leads only; hidden Local advertisers
    are already off recs()) */
function inCardFor(string $to, string $role): ?array {
    $to = strtolower(trim($to)); if ($to === '') return null;
    foreach ($role === 'expo' ? ['expo'] : ['sponsor', 'expo'] as $w) foreach (recs($w) as $C) if (empty($C['off']) && in_array($to, recEmails($C), true)) return [$w, $C];
    return null;
}
/** the most the files of one forward may weigh together (the Peak email sender's own limit; about 2 MB) */
function inFwdCap(): int { if (function_exists('tmLoad')) tmLoad(); return defined('PM_ATT_MAX') ? (int) PM_ATT_MAX : 2000000; }
/** which of the email's files go: $keep = the numbers the person kept (null: all of them), planned on Microsoft's sizes, in order, as
    many as fit. ['send' => [n], 'big' => [names too large], 'off' => [names that are not plain files: they open in Outlook]] */
function inFwdPlan(array $R, ?array $keep): array {
    $cap = inFwdCap(); $tot = 0; $o = ['send' => [], 'big' => [], 'off' => []]; $k = null;
    if ($keep !== null) { $k = []; foreach ($keep as $x) if (is_int($x) || (is_string($x) && ctype_digit($x))) $k[(int) $x] = 1; }
    foreach (array_values((array) ($R['att'] ?? [])) as $i => $a) {
        if ($k !== null && !isset($k[$i])) continue;
        $nm = (string) ($a['n'] ?? '') ?: 'attachment'; $sz = max(0, (int) ($a['size'] ?? 0));
        if ((string) ($a['id'] ?? '') === '' || ($a['kind'] ?? '') !== '#microsoft.graph.fileAttachment') { $o['off'][] = $nm; continue; }
        if ($tot + $sz > $cap) { $o['big'][] = $nm; continue; }
        $tot += $sz; $o['send'][] = $i;
    }
    return $o;
}
/** those files' bytes, fetched from the mailbox by this email's own list: ['files' => [[name, type, bytes]], 'sent' => [n], 'names' => [...],
    'big' => [names over the cap once their real size is known], 'miss' => [names Microsoft did not give]] */
function inFwdFetch(array $R, array $idx): array {
    $o = ['files' => [], 'sent' => [], 'names' => [], 'big' => [], 'miss' => []]; if (!$idx) return $o;
    $b = inBox($R); $cap = inFwdCap(); $tot = 0; $A = array_values((array) ($R['att'] ?? []));
    foreach ($idx as $i) {
        $a = $A[(int) $i] ?? null; if (!$a) continue; $nm = (string) ($a['n'] ?? '') ?: 'attachment'; $bytes = false; $j = [];
        if ($b !== '') { try { [$s, $j] = pmGraph('GET', $b . '/messages/' . rawurlencode((string) $R['mid']) . '/attachments/' . rawurlencode((string) $a['id']));
            $bytes = $s === 200 && is_string($j['contentBytes'] ?? null) ? base64_decode((string) $j['contentBytes'], true) : false; } catch (Throwable $e) { error_log('peak desk forward file: ' . $e->getMessage()); $bytes = false; } }
        if ($bytes === false || $bytes === '') { $o['miss'][] = $nm; continue; }
        if ($tot + strlen($bytes) > $cap) { $o['big'][] = $nm; continue; }
        $tot += strlen($bytes);
        $o['files'][] = ['name' => $nm, 'type' => (string) ($a['type'] ?? '') !== '' ? (string) $a['type'] : (string) ($j['contentType'] ?? ''), 'bytes' => $bytes]; $o['sent'][] = (int) $i; $o['names'][] = $nm;
    }
    return $o;
}
/** the files of a forward, planned and fetched: inFwdFetch's answer plus 'off' (not plain files, or not given), 'big' from both */
function inFwdFiles(array $R, ?array $keep): array {
    $pl = inFwdPlan($R, $keep); $g = inFwdFetch($R, $pl['send']);
    $g['big'] = array_merge($pl['big'], $g['big']); $g['off'] = array_merge($pl['off'], $g['miss']); return $g;
}
/** the quote under a forward: the header block, then their words; which files went, and which stayed on the email in the Inbox */
function inFwdQuote(array $R, ?array $fx = null): string {
    $d = (new DateTimeImmutable('@' . (int) $R['at']))->setTimezone(new DateTimeZone('America/Denver'));
    $to = array_values(array_filter(array_map(fn($x) => (string) ($x['address'] ?? ''), (array) ($R['rcpt']['to'] ?? []))));
    if (!$to) $to = [(string) (($R['mb'] ?? '') !== '' ? $R['mb'] : (defined('TM_ORGANIZER') ? TM_ORGANIZER : 'partnerships@peakpickleball.us'))];
    $from = (string) ($R['name'] ?? '') !== '' ? $R['name'] . ' <' . $R['from'] . '>' : (string) $R['from'];
    $fx ??= ['names' => [], 'big' => [], 'off' => array_map(fn($a) => (string) ($a['n'] ?? ''), (array) ($R['att'] ?? []))];
    return "---------- Forwarded message ----------\nFrom: " . $from . "\nDate: " . $d->format('D, M j, Y \a\t g:i A') . "\nSubject: " . (string) $R['subject'] . "\nTo: " . implode(', ', $to)
        . ($fx['names'] ? "\nAttached: " . implode(', ', $fx['names']) : '')
        . ($fx['big'] ? "\nNot attached (too large), still on the email in the Inbox: " . implode(', ', $fx['big']) : '')
        . ($fx['off'] ? "\nNot attached, still on the email in the Inbox: " . implode(', ', $fx['off']) : '') . "\n\n" . trim((string) ($R['text'] ?? ''));
}
/** the Cc line as typed (a list or "a@x.com, b@y.com"): [[address, name]] or ['error' => ...] */
function inCcIn($cc, string $to): array {
    $L = is_array($cc) ? $cc : preg_split('/[\s,;]+/', (string) $cc); $o = [];
    foreach ((array) $L as $c) {
        $a = strtolower(trim((string) (is_array($c) ? ($c['address'] ?? $c['email'] ?? '') : $c))); if ($a === '') continue;
        if (!filter_var($a, FILTER_VALIDATE_EMAIL)) return ['error' => '“' . mb_substr($a, 0, 80) . '” does not look like an email.'];
        if ($a !== $to) $o[$a] = ['address' => $a, 'name' => ''];
    }
    if (count($o) > 10) return ['error' => 'Copy ten people at most.'];
    return array_values($o);
}
/** Send a composed or forwarded email (the claim lock is checked first, in desk.php, as for a card's email) */
function inCompose(array $b, string $me, string $role = 'seller'): array {
    if (!dmConf()['on']) return ['ok' => false, 'error' => 'Desk emails are off. They turn on once Matthew says go.', 'code' => 400];
    $fiid = (string) ($b['fwd'] ?? ''); $F = null;
    if ($fiid !== '') { $F = inGet($fiid); if (!$F) return ['ok' => false, 'error' => 'No such email.', 'code' => 404]; }
    $note = trim(str_replace("\r", '', (string) ($b['text'] ?? '')));
    $d = dmIn(['re' => ''] + ($F && $note === '' ? ['text' => '-'] + $b : $b)); if (isset($d['error'])) return ['ok' => false, 'error' => $d['error'], 'code' => 400];
    if ($F && $note === '') $d['text'] = '';   /* a forward may go with no words of their own */
    $cc = inCcIn($b['cc'] ?? [], $d['to']); if (isset($cc['error'])) return ['ok' => false, 'error' => $cc['error'], 'code' => 400];
    $mb = tmMailbox(); if (!$mb['ok']) return ['ok' => false, 'error' => 'It can\'t send right now: ' . $mb['why'] . '.', 'code' => 400];
    /* the files (2026-12-08.2): "files" = the numbers of the forwarded email's files the person kept; none given = all of them */
    $keep = $F && array_key_exists('files', $b) ? (is_array($b['files']) ? $b['files'] : []) : null;
    $fx = null; $files = function () use (&$fx, $F, $keep) { return $fx ??= $F ? inFwdFiles($F, $keep) : ['files' => [], 'sent' => [], 'names' => [], 'big' => [], 'off' => []]; };
    $quote = fn() => $F ? inFwdQuote($F, $files()) : '';
    $notAtt = fn() => array_merge($files()['big'], $files()['off']);
    $priv = $F && (inLanes(inAll())[$fiid]['lane'] ?? 'inbox') === 'me';
    $mine = dmMine($me); $ref = 'dm' . bin2hex(random_bytes(5));
    $hit = inCardFor($d['to'], $role);
    if ($hit) {
        [$w, $C] = $hit; $id = (string) $C['id'];
        $no = dmMayGet($C, $d['to']); if ($no !== '') return ['ok' => false, 'error' => 'Not sent: ' . $no . '.', 'code' => 400];
        if ($d['book'] && !bkConf()['on']) return ['ok' => false, 'error' => 'Booking links are off, so the booking link would not work. Take {book} out.', 'code' => 400];
        unset($d['re']);
        $q = $quote(); $fz = $files();
        withLock(fn() => commit($w, [['t' => W($w)['T']['dmail'], 'id' => $id, 'ref' => $ref, 'sig' => $mine['sig'], 'replyto' => $mine['replyto'], 'by' => $me, 'at' => time()] + $d
            + ($cc ? ['cc' => $cc] : []) + ($F ? ['quote' => $q, 'fwd' => $fiid] : []) + ($fz['sent'] ? ['fatt' => $fz['sent'], 'files' => $fz['names']] : [])]));
        $x = dmDeliver($w, $id, $ref, $me, $fz['files']); $ok = in_array($x['state'] ?? '', ['sent', 'dup'], true);
        if ($F) inRow(['t' => 'fwd', 'iid' => $fiid, 'ref' => $ref, 'ok' => $ok, 'to' => $d['to'], 'w' => $w, 'id' => $id, 'by' => $me]);
        $off = array_map(fn($y) => ['email' => (string) ($y['address'] ?? ''), 'why' => (string) ($y['why'] ?? '')], (array) ($x['ccOff'] ?? []));
        return ['ok' => true, 'ref' => $ref, 'card' => ['w' => $w, 'id' => $id, 'name' => (string) $C['name']], 'to' => $d['to']] + $x + ['cc' => [], 'ccOff' => []] + ['ccOff' => $off, 'files' => $fz['names'], 'notAtt' => $notAtt()];
    }
    $no = dmMayGet(['dnc' => []], $d['to']); if ($no !== '') return ['ok' => false, 'error' => 'Not sent: ' . $no . '.', 'code' => 400];
    if ($d['book']) return ['ok' => false, 'error' => 'A booking link needs a company: this address is on no card. Add it to the company first, or take {book} out.', 'code' => 400];
    $ccOk = []; $ccOff = [];
    foreach ($cc as $c) { $n = dmMayGet(['dnc' => []], $c['address']); if ($n !== '') $ccOff[] = ['email' => $c['address'], 'why' => $n]; else $ccOk[] = $c; }
    $q = $quote(); $fz = $files();
    $m = dmCompose($d + ['sig' => $mine['sig'], 'quote' => $q], $ref);
    if (deskCalLink($m['subject'], $m['text'], $m['html'])) return ['ok' => false, 'error' => DESK_CALLINK_WHY, 'code' => 400];
    $row = ['t' => 'cmail', 'ref' => $ref, 'to' => $d['to'], 'name' => $d['name'], 'subject' => $d['subject'], 'text' => $d['text'], 'by' => $me] + ($F ? ['fwd' => $fiid, 'quote' => $q] : []) + ($fz['names'] ? ['files' => implode(', ', $fz['names'])] : []) + ($priv || (!empty($b['mine']) && inIsTeam($me)) ? ['priv' => 1] : []);
    $x = pmDeskSend(['ref' => $ref, 'to' => $d['to'], 'name' => $d['name'], 'subject' => $m['subject'], 'text' => $m['text'], 'html' => $m['html'], 'replyTo' => $mine['replyto'], 'replyName' => $me,
        'w' => '', 'org' => '', 'company' => '', 'by' => $me] + ($ccOk ? ['cc' => $ccOk] : []) + ($fz['files'] ? ['files' => $fz['files']] : []));
    $ok = !empty($x['ok']); $sentCc = $ok ? (array) ($x['cc'] ?? []) : [];
    foreach ((array) ($x['ccOff'] ?? []) as $y) $ccOff[] = ['email' => (string) ($y['address'] ?? ''), 'why' => (string) ($y['why'] ?? '')];
    if (!logAdd($row + ['ok' => $ok, 'why' => $ok ? '' : (string) ($x['why'] ?? 'it did not send')] + ($sentCc ? ['cc' => implode(', ', $sentCc)] : []) + ($ccOff ? ['ccOff' => implode(', ', array_column($ccOff, 'email'))] : []) + ['at' => time()] + deskGoMark(), IN_COMPOSE_LOG))
        error_log('peak desk compose: compose.log could not be written');
    if ($F) inRow(['t' => 'fwd', 'iid' => $fiid, 'ref' => $ref, 'ok' => $ok, 'to' => $d['to'], 'by' => $me]);
    return ['ok' => true, 'ref' => $ref, 'card' => null, 'state' => $ok ? (!empty($x['dup']) ? 'dup' : 'sent') : 'failed', 'why' => $ok ? '' : (string) ($x['why'] ?? 'it did not send'), 'to' => $d['to'], 'cc' => $sentCc, 'ccOff' => $ccOff, 'files' => $fz['names'], 'notAtt' => $notAtt()];
}
/** Sent: the composed and forwarded emails on no card, newest first (the expo account: its own; a private one: Matthew and Claire only) */
function inComposed(string $me, string $role): array {
    $o = [];
    foreach (logRows(IN_COMPOSE_LOG) as $r) {
        if (($r['t'] ?? '') !== 'cmail') continue;
        if (!empty($r['priv']) && !inIsTeam($me)) continue;
        if ($role === 'expo' && (string) ($r['by'] ?? '') !== $me) continue;
        $o[] = ['ref' => (string) $r['ref'], 'to' => (string) $r['to'], 'name' => (string) ($r['name'] ?? ''), 'subject' => (string) $r['subject'], 'text' => (string) ($r['text'] ?? ''), 'quote' => (string) ($r['quote'] ?? ''),
            'fwd' => (string) ($r['fwd'] ?? ''), 'files' => (string) ($r['files'] ?? ''), 'by' => (string) $r['by'], 'at' => (int) $r['at'], 'ok' => !empty($r['ok']), 'why' => (string) ($r['why'] ?? ''), 'cc' => (string) ($r['cc'] ?? '')]
            + (isset($r['via']) ? ['via' => (string) $r['via'], 'go' => (string) ($r['go'] ?? '')] : []);   /* 12 Dec 2026: sent by J.A.R.V.I.S., on Matthew's words */
    }
    usort($o, fn($a, $b) => $b['at'] <=> $a['at']);
    return array_slice($o, 0, 150);
}

/* ---- alerts: who wants what ---- */
function alKey(string $name): string { return strtolower(trim($name)); }
/** a person's alert settings, with the defaults: replies to my emails ON, new Inbox mail ON for admins and OFF for sellers (3 Dec evening,
    Matthew: "Cai shouldnt get notification for someone responding to an email bria sent": a seller hears only of replies to their own emails
    unless they turn the whole Inbox on), the email heads-up OFF (Matthew: "We dont want to email people notifications": the alert is the
    push to the phone or computer), quiet hours ON */
function alPrefs(string $name): array {
    $p = jread('people-settings.json', [])[alKey($name)]['alerts'] ?? []; $p = is_array($p) ? $p : [];
    $on = fn(string $k, bool $def) => array_key_exists($k, $p) ? !empty($p[$k]) : $def;
    $role = ''; foreach (alPeople() as $n => $r) if (alKey($n) === alKey($name)) $role = $r;
    return ['mine' => $on('mine', true), 'inbox' => $on('inbox', $role === 'admin'), 'email' => $on('email', false), 'quiet' => $on('quiet', true)];
}
/** where a person's email alert goes: their own reply address (More, My email & booking link), '' when they set none */
function alAddr(string $name): string { $e = strtolower(trim((string) (jread('people-settings.json', [])[alKey($name)]['replyto'] ?? ''))); return filter_var($e, FILTER_VALIDATE_EMAIL) ? $e : ''; }
function alSave(string $name, array $in): array {
    $lk = fopen(DATA_DIR . '/people-settings.lock', 'c'); flock($lk, LOCK_EX);
    try {
        $all = jread('people-settings.json', []); $k = alKey($name); $cur = alPrefs($name);
        foreach (['mine', 'inbox', 'email', 'quiet'] as $f) if (array_key_exists($f, $in)) $cur[$f] = !empty($in[$f]);
        if ($cur['email'] && alAddr($name) === '') return ['error' => 'Put your own email in "Replies to my emails go to" first: the heads-up goes there.'];
        $all[$k] = (is_array($all[$k] ?? null) ? $all[$k] : ['name' => $name]) + ['name' => $name];
        $all[$k]['alerts'] = $cur + ['at' => time()];
        if (!jwrite('people-settings.json', $all)) return ['error' => 'It could not be saved.'];
    } finally { flock($lk, LOCK_UN); fclose($lk); }
    return alPrefs($name);
}
/** the people who can get alerts: name => role (sellers, admins, the expo-only accounts for their own companies; never Claude Check) */
function alPeople(): array { $o = []; foreach (jread('accounts.json', ['codes' => []])['codes'] as $a) { $n = (string) ($a['name'] ?? ''); if ($n !== '' && $n !== 'Claude Check') $o[$n] = (string) ($a['role'] ?? ''); } return $o; }
function alSubs(): array { $j = jread('push-subs.json', []); return is_array($j) ? $j : []; }
function alDevices(string $who): array { $o = []; foreach (alSubs() as $h => $s) if (alKey((string) ($s['who'] ?? '')) === alKey($who)) $o[$h] = $s; return $o; }
/** can this person be reached at all: a device with alerts on, or the email heads-up */
function alReach(string $who): bool { return (bool) alDevices($who) || (alPrefs($who)['email'] && alAddr($who) !== ''); }
/** kind 'reply' on a card owned by a person: that owner; a reply to a blast (owner "Peak email" or nobody) or kind 'inbox': everyone with
    New Inbox mail on (sellers and admins) */
function alRecipients(string $kind, string $owner): array {
    $P = alPeople();
    if ($kind === 'reply' && $owner !== '' && $owner !== 'Peak email') {
        foreach ($P as $n => $role) if (alKey($n) === alKey($owner)) return alPrefs($n)['mine'] && alReach($n) ? [$n] : [];
        return [];
    }
    /* 'any' (Hiring): anyone with either alert on, since a candidate's email is theirs to answer whatever the Inbox default */
    $o = []; foreach ($P as $n => $role) if (in_array($role, ['admin', 'seller'], true) && ($kind === 'any' ? alPrefs($n)['inbox'] || alPrefs($n)['mine'] : alPrefs($n)['inbox']) && alReach($n)) $o[] = $n;
    return $o;
}
/** queue one alert for each person (once per $key, whoever asks again) */
function alertNew(string $key, string $kind, string $text, string $url, array $who): void {
    if (!$who) return;
    alEdit(function (array $A) use ($key, $kind, $text, $url, $who) {
        if (isset($A['keys'][$key])) return $A;
        $now = inNow(); $A['keys'][$key] = $now;
        foreach ($who as $n) $A['q'][] = ['k' => $key, 'who' => (string) $n, 'at' => $now, 'kind' => $kind, 'text' => mb_substr($text, 0, 140), 'url' => $url, 'push' => 0, 'mail' => 0];
        foreach ($A['keys'] as $k => $t) if ($t < $now - 7 * 86400) unset($A['keys'][$k]);
        return $A;
    });
}
function alEdit(callable $fn) {
    $lk = fopen(DATA_DIR . '/alerts.lock', 'c'); if (!$lk) throw new RuntimeException('No alerts lock.'); flock($lk, LOCK_EX);
    try { $A = jread(AL_FILE, []); $A += ['q' => [], 'keys' => [], 'mailLast' => []]; $B = $fn($A); if (is_array($B)) { jwrite(AL_FILE, $B); @chmod(DATA_DIR . '/' . AL_FILE, 0600); } return $B; }
    finally { flock($lk, LOCK_UN); fclose($lk); }
}
/** who sent the email a reply answers (3 Dec evening, Matthew: "make sure its catered to only whoever replies to their specific email"): the
    newest send to their address before it came (else the newest to the card), from the Peak email sender's log, as My leads decides it
    (inViaOf). ['who' => the desk person, 'me' => Matthew's (his blast, his desk email, one Claire or Bria's outreach account sent for him,
    an automatic one), 'known' => false when no send is found or its sender is not a desk login] */
function alSenderOf(array $mail, string $w, string $id): array {
    $no = ['who' => '', 'me' => false, 'known' => false];
    try {
        $S = $mail ? inSends() : null; if ($S === null) return $no;
        $v = inViaOf(['from' => (string) ($mail['from'] ?? ''), 'at' => (int) ($mail['at'] ?? 0) ?: inNow() + 1, 'card' => $id !== '' ? ['w' => $w, 'id' => $id] : null], $S);
        if ($v['k'] === 'none') return $no;
        if ($v['own'] === 'me') return ['who' => IN_OWNER, 'me' => true, 'known' => true];
        foreach (alPeople() as $n => $role) if (alKey($n) === alKey((string) $v['by'])) return ['who' => $n, 'me' => false, 'known' => true];
    } catch (Throwable $e) { error_log('peak desk alert sender: ' . $e->getMessage()); }
    return $no;
}
/** a reply was put on a card (deskReplied): alert whoever sent the email it answers (3 Dec evening), else the card's owner, else the Inbox
    watchers (admins, and sellers who turned New Inbox mail on). Never for STOP. */
function deskAlertReply(string $w, array $R, string $ref, string $mine = '', bool $blast = false, array $mail = []): void {
    try {
        $id = (string) ($R['id'] ?? ''); $name = trim((string) ($R['name'] ?? '')) ?: 'A company';
        /* 30 Nov: a seller owns the card (they took it after the automatic email, before this reply): Matthew alone is told, and that they own it */
        $own = (string) ($R['owner'] ?? ''); $sel = !ownerOpen($own) && !inIsTeam($own) ? ' · ' . $own . ' owns the card' : '';
        /* one of Matthew's My leads (2026-11-24): he alone is told, and it opens there */
        if ($mine !== '') { alertNew('rp:' . ($ref !== '' ? $ref : $w . ':' . $id . ':' . inNow()), 'reply', $name . ' replied (My leads)' . $sel, './#myleads/' . $mine, inOwnerWho()); return; }
        /* 30 Nov: a reply to his automatic email with no email kept (his Outlook): his alone too (it used to go to everyone) */
        if ($blast) { alertNew('rp:' . ($ref !== '' ? $ref : $w . ':' . $id . ':' . inNow()), 'reply', $name . ' replied to your automatic email' . $sel, './#card/' . $w . '/' . $id, inOwnerWho()); return; }
        /* 3 Dec evening: the person who sent the email they answer, never another seller (Bria's email answered: Bria, not Cai, not the owner) */
        $s = alSenderOf($mail, $w, $id);
        if ($s['known']) { $who = $s['me'] ? inOwnerWho() : (alPrefs($s['who'])['mine'] && alReach($s['who']) ? [$s['who']] : []);
            alertNew('rp:' . ($ref !== '' ? $ref : $w . ':' . $id . ':' . inNow()), 'reply', $name . ' replied' . ($s['me'] ? $sel : ''), './#card/' . $w . '/' . $id, $who); return; }
        alertNew('rp:' . ($ref !== '' ? $ref : $w . ':' . $id . ':' . inNow()), 'reply', $name . ' replied', './#card/' . $w . '/' . $id, alRecipients('reply', (string) ($R['owner'] ?? '')));
    } catch (Throwable $e) { error_log('peak desk alert: ' . $e->getMessage()); }
}
function alQuiet(int $t): bool { $h = (int) date('G', $t); return $h >= 21 || $h < 7; }

/* ---- unanswered replies (2026-12-06, Matthew: "build the alert first"; PLE Chiropractic asked for details by email on Thu 3 Dec and nobody
   answered for 3+ days). A lead's email on a Sponsors or Expo card (the kind deskAlertReply tells someone of) that nobody on our side has
   answered: no desk reply on its conversation, no email from Peak's own team in it, no Mark as answered, no Done, no desk email to them or
   to the card since (by anyone, from a card or the Inbox; never "Peak email"'s automatic ones). After 1 business day (Mon-Fri, Colorado
   time; Fri 3 pm is due Mon 3 pm) the person the reply alert went to is told again ("un1:"); after 2, Matthew too ("un2:"). Matthew's own
   (My leads, a reply to his blast or his desk email): only he, once, at 1 business day. Never a STOP, an auto-reply, a calendar answer
   (Accepted: / Declined: / Tentative:), a bounce, Other, a removed card or Hiring (never in inbox.log). The clock starts at their first
   email since our last answer, and its id is the alert's key, so their writing again does not start it over. Run by `php desk.php alerts`
   before the flush (unScan); the Inbox shows "Waiting 1 day" / "Waiting 2 days" on the conversation (inList, waitBd). ---- */
const UN_DAYS_MAX = 6;   /* a reply older than this (calendar days) is never alerted: alert keys are kept 7 days, so none comes twice */
/** the moment $n business days have passed since $t (Colorado time); one on a weekend counts from Monday 00:00 */
function unDue(int $t, int $n): int {
    $d = (new DateTimeImmutable('@' . $t))->setTimezone(new DateTimeZone('America/Denver'));
    if ((int) $d->format('N') >= 6) $d = $d->modify('next monday')->setTime(0, 0);
    for ($i = 0; $i < $n; $i++) { $d = $d->modify('+1 day'); while ((int) $d->format('N') >= 6) $d = $d->modify('+1 day'); }
    return $d->getTimestamp();
}
/** an email that is never a question waiting on us: STOP, an auto-reply, a calendar's answer, a bounce, Other */
function unSkip(array $R): bool {
    return ($R['cat'] ?? '') !== 'mail' || !empty($R['stop']) || !empty($R['auto']) || (bool) preg_match('/^\s*(accepted|declined|tentative)\s*:/i', (string) ($R['subject'] ?? '')) || inIsNdr($R)
        || (function_exists('deskHiringMail') && deskHiringMail(['from' => (string) ($R['from'] ?? ''), 'subject' => (string) ($R['subject'] ?? ''), 'text' => (string) ($R['text'] ?? '')]));
}
/** the conversations waiting on us: the newest email's iid => [iid (their first email since our last answer: the key), start, n (business
    days waited, 0-2), w, id, card (the card's record), lane, from, name] */
function inWaiting(int $now, ?array $all = null, ?array $S = null): array {
    $all ??= inAll(); $S ??= inStates($all, $now); $K = inKeys($all); $T = []; $o = [];
    foreach ($all as $R) { $k = $K[(string) $R['iid']] ?? ''; if ($k !== '') $T[$k][] = $R; }
    $sends = null; $cards = [];
    foreach ($T as $L) {
        usort($L, fn($a, $b) => [(int) $a['at'], (string) $a['iid']] <=> [(int) $b['at'], (string) $b['iid']]);
        $N = null; foreach ($L as $R) if (!inStaff($R)) $N = $R;
        if (!$N || (int) $N['at'] < $now - UN_DAYS_MAX * 86400 - 86400) continue;
        $x = $S[(string) $N['iid']] ?? null; if (!$x || $x['b'] !== 'open' || ($x['how'] ?? '') !== '' || unSkip($N)) continue;
        /* our last answer anywhere in the conversation, then their first email after it */
        $A = 0; foreach ($L as $R) $A = max($A, inStaff($R) ? (int) $R['at'] : max(inReplyAt($R), (int) ($R['done']['at'] ?? 0)));
        $F = null; foreach ($L as $R) if (!inStaff($R) && (int) $R['at'] > $A && !unSkip($R)) { $F = $R; break; }
        if (!$F) continue; $start = (int) $F['at'];
        if ($start < $now - UN_DAYS_MAX * 86400) continue;
        $card = null; foreach (array_reverse($L) as $R) if (!inStaff($R) && in_array((string) ($R['card']['w'] ?? ''), ['sponsor', 'expo'], true) && (string) ($R['card']['id'] ?? '') !== '') { $card = $R['card']; break; }
        if (!$card) continue; $w = (string) $card['w']; $id = (string) $card['id'];
        $cards[$w] ??= function_exists('recsAll') ? recsAll($w) : []; $C = $cards[$w][$id] ?? null;
        if (!$C || !empty($C['off'])) continue;
        /* a desk email to them or to the card since (any person; not the automatic ones) */
        $ans = false; $from = strtolower((string) $N['from']);
        foreach ((array) ($C['dmails'] ?? []) as $d) if (($d['state'] ?? '') === 'sent' && (string) ($d['by'] ?? '') !== PE_BY && (int) ($d['sentAt'] ?? $d['at'] ?? 0) >= $start) $ans = true;
        if (!$ans) { $sends ??= (inSends() ?? []);
            foreach ($sends as $s) if ($s['k'] === 'deskmail' && $s['by'] !== PE_BY && $s['at'] >= $start && ($s['to'] === $from || ($s['w'] === $w && $s['org'] === $id))) { $ans = true; break; } }
        if ($ans) continue;
        $n = 0; while ($n < 2 && unDue($start, $n + 1) <= $now) $n++;
        $o[(string) $N['iid']] = ['iid' => (string) $F['iid'], 'start' => $start, 'n' => $n, 'w' => $w, 'id' => $id, 'card' => $C, 'lane' => (string) ($x['lane'] ?? 'inbox'),
            'from' => (string) $F['from'], 'name' => (string) ($F['name'] ?? ''), 'newest' => (string) $N['iid']];
    }
    return $o;
}
/** the scan (`php desk.php alerts`, before the flush): queue the 1- and 2-business-day alerts that are due. Returns the counts. */
function unScan(?int $now = null): array {
    $now ??= inNow(); $out = ['waiting' => 0, 'un1' => 0, 'un2' => 0];
    $keys = (array) (jread(AL_FILE, [])['keys'] ?? []);
    foreach (inWaiting($now) as $u) {
        if ($u['n'] < 1) continue; $out['waiting']++;
        $C = $u['card']; $name = trim((string) ($C['name'] ?? '')) ?: ($u['name'] !== '' ? $u['name'] : $u['from']);
        $own = (string) ($C['owner'] ?? ''); $url = './#card/' . $u['w'] . '/' . $u['id'];
        /* who the reply alert went to (deskAlertReply): Matthew's own, the person who sent the email it answers, else the card's owner, else the Inbox watchers */
        $mine = $u['lane'] === 'me'; $whose = ''; $who = [];
        if ($mine) { $url = './#myleads/' . $u['newest']; $whose = IN_OWNER; }
        else {
            $s = alSenderOf(['from' => $u['from'], 'at' => $u['start']], $u['w'], $u['id']);
            if ($s['known']) { $whose = $s['me'] ? IN_OWNER : $s['who']; if (!$s['me']) $who = alPrefs($s['who'])['mine'] && alReach($s['who']) ? [$s['who']] : []; }
            else { $whose = !ownerOpen($own) ? $own : ''; $who = alRecipients('reply', $own); }
        }
        if (inIsTeam($whose)) {   /* Matthew's own: only he, once, at 1 business day */
            if (!isset($keys['un1:' . $u['iid']])) { alertNew('un1:' . $u['iid'], 'reply', $name . ' has waited 1 business day for an answer', $url, inOwnerWho()); $out['un1']++; }
            continue;
        }
        if ($u['n'] === 1 && !isset($keys['un1:' . $u['iid']])) { alertNew('un1:' . $u['iid'], 'reply', $name . ' has waited 1 business day for an answer', $url, $who); $out['un1']++; }
        if ($u['n'] >= 2 && !isset($keys['un2:' . $u['iid']])) {
            alertNew('un2:' . $u['iid'], 'reply', $name . ' has waited 2 business days (' . ($whose !== '' ? $whose . '’s' : 'nobody owns the card') . ')', $url, array_values(array_unique(array_merge($who, inOwnerWho()))));
            $out['un2']++;
        }
    }
    return $out;
}

/* ---- alerts: the devices and the key ---- */
function alVapid(bool $make = false): ?array {
    $f = DATA_DIR . '/push-vapid.json';
    $j = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
    if (is_array($j) && !empty($j['publicKey']) && !empty($j['privateKey'])) return $j;
    if (!$make || file_exists($f)) return null;
    require_once __DIR__ . '/webpush.php';
    $lk = fopen($f . '.lock', 'c'); flock($lk, LOCK_EX);
    try {
        clearstatcache(); if (file_exists($f)) { $j = json_decode((string) file_get_contents($f), true); return is_array($j) ? $j : null; }
        $k = vapidKeysGenerate();
        $j = ['publicKey' => $k['publicKey'], 'privateKey' => $k['privateKey'], 'subject' => 'https://traverseplatforms.com/', 'made' => time()];
        $tmp = $f . '.tmp'; if (@file_put_contents($tmp, json_encode($j, JSON_UNESCAPED_SLASHES), LOCK_EX) === false) return null;
        @chmod($tmp, 0600); rename($tmp, $f);
        return $j;
    } catch (Throwable $e) { error_log('peak desk push key not made: ' . mb_substr($e->getMessage(), 0, 120)); return null; }
    finally { flock($lk, LOCK_UN); fclose($lk); }
}
function alHttpOk(): bool { return inTestEnv('DESK_PUSH_ALLOW_HTTP') !== ''; }   /* the tests' push service is a plain listener on 127.0.0.1 */
/* 30 Nov (review item 7): a device's push address must be one of the browsers' own push services (Chrome/Edge/Android: Google; Firefox:
   Mozilla; Windows: WNS; Safari and iPhone: Apple), so a signed-in person cannot make the server post to a host of their choosing */
const AL_PUSH_HOSTS = '/(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/i';
function alHostOk(string $endpoint): bool {
    if (alHttpOk() && str_starts_with($endpoint, 'http://127.0.0.1')) return true;
    $h = (string) parse_url($endpoint, PHP_URL_HOST);
    return str_starts_with($endpoint, 'https://') && $h !== '' && (bool) preg_match(AL_PUSH_HOSTS, $h);
}
function alSubAdd(string $who, array $sub, string $device, bool $phone): array {
    require_once __DIR__ . '/webpush.php';
    $chk = $sub; $ep = (string) ($sub['endpoint'] ?? '');
    if (alHttpOk() && str_starts_with($ep, 'http://127.0.0.1')) $chk['endpoint'] = 'https://' . substr($ep, 7);
    if (($e = webpushSubscriptionError($chk)) !== null) return ['ok' => false, 'error' => 'This device’s alert sign-up is not usable (' . $e . ').'];
    if (!alHostOk($ep)) return ['ok' => false, 'error' => 'This device’s alert sign-up is not usable (its push address is not a browser push service).'];
    $h = substr(hash('sha256', $ep), 0, 16);
    $lk = fopen(DATA_DIR . '/push-subs.lock', 'c'); flock($lk, LOCK_EX);
    try {
        $a = alSubs();
        $mine = array_filter($a, fn($s) => alKey((string) ($s['who'] ?? '')) === alKey($who));
        if (!isset($a[$h]) && count($mine) >= AL_DEVICES) { uasort($mine, fn($x, $y) => ($x['seen'] ?? 0) <=> ($y['seen'] ?? 0)); unset($a[array_key_first($mine)]); }
        $a[$h] = ['who' => $who, 'sub' => ['endpoint' => $ep, 'keys' => ['p256dh' => (string) $sub['keys']['p256dh'], 'auth' => (string) $sub['keys']['auth']]],
            'device' => mb_substr((string) preg_replace('/[^A-Za-z0-9 .\'-]/', '', $device), 0, 30) ?: 'device', 'phone' => $phone, 'at' => (int) ($a[$h]['at'] ?? time()), 'seen' => time(), 'ok' => (int) ($a[$h]['ok'] ?? 0)];
        if (!jwrite('push-subs.json', $a)) return ['ok' => false, 'error' => 'It could not be saved.'];
        @chmod(DATA_DIR . '/push-subs.json', 0600);
    } finally { flock($lk, LOCK_UN); fclose($lk); }
    return ['ok' => true, 'id' => $h];
}
/** take a device off: by its endpoint (this device) or its id (the list); only the person's own */
function alSubDrop(string $who, string $endpoint, string $id): array {
    $h = $id !== '' ? $id : substr(hash('sha256', $endpoint), 0, 16);
    $lk = fopen(DATA_DIR . '/push-subs.lock', 'c'); flock($lk, LOCK_EX);
    try { $a = alSubs(); if (isset($a[$h]) && alKey((string) $a[$h]['who']) === alKey($who)) { unset($a[$h]); jwrite('push-subs.json', $a); } }
    finally { flock($lk, LOCK_UN); fclose($lk); }
    return ['ok' => true];
}
/** what the page shows: my settings, my devices (names only), where the email heads-up would go */
function alOut(string $me): array {
    $d = []; foreach (alDevices($me) as $h => $s) $d[] = ['id' => $h, 'device' => (string) ($s['device'] ?? ''), 'phone' => !empty($s['phone']), 'at' => (int) ($s['at'] ?? 0), 'ok' => (int) ($s['ok'] ?? 0)];
    return alPrefs($me) + ['devices' => $d, 'addr' => alAddr($me)];
}
/** one push to every device of one person: the number it reached */
function alPush(string $who, string $text, string $url, string $tag): int { return alPushTo($who, $text, $url, $tag)['n']; }
/** one push to a person's devices (all, or only the ids in $only): ['n' => reached, 'failed' => ids that should be tried again]; a device
    the push service says is gone (404/410) is taken off and not retried */
function alPushTo(string $who, string $text, string $url, string $tag, ?array $only = null): array {
    $subs = array_filter(alDevices($who), fn($s) => alHostOk((string) ($s['sub']['endpoint'] ?? ''))); if ($only !== null) $subs = array_intersect_key($subs, array_flip($only));
    if (!$subs) return ['n' => 0, 'failed' => []];
    $v = alVapid(false); if (!$v) return ['n' => 0, 'failed' => []];
    require_once __DIR__ . '/webpush.php';
    $payload = (string) json_encode(['title' => 'Peak desk', 'body' => $text, 'url' => $url, 'tag' => $tag, 'at' => inNow()], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $opts = ['urgency' => 'high', 'topic' => substr((string) preg_replace('/[^A-Za-z0-9_-]/', '', $tag), 0, 32) ?: 'peakdesk', 'timeout' => 10] + (alHttpOk() ? ['allowHttp' => true] : []);
    $n = 0; $gone = []; $ok = []; $failed = [];
    foreach ($subs as $h => $s) {
        $r = webpushSend((array) $s['sub'], $payload, $v, 86400, $opts);
        if ($r['ok']) { $n++; $ok[] = $h; } elseif ($r['gone']) $gone[] = $h; else { $failed[] = (string) $h; error_log('peak desk push failed (' . mb_substr((string) ($s['device'] ?? ''), 0, 30) . '): ' . mb_substr((string) $r['error'], 0, 160)); }
    }
    if ($gone || $ok) {
        $lk = fopen(DATA_DIR . '/push-subs.lock', 'c'); flock($lk, LOCK_EX);
        try { $a = alSubs(); foreach ($gone as $h) unset($a[$h]); foreach ($ok as $h) if (isset($a[$h])) $a[$h]['ok'] = time(); jwrite('push-subs.json', $a); }
        finally { flock($lk, LOCK_UN); fclose($lk); }
    }
    return ['n' => $n, 'failed' => $failed];
}
/** one email heads-up from Peak Partnerships (desk-staffmail.php smSend, 10 Dec .5; was the Traverse website's Gmail). Queued there when
    Microsoft does not take it, so one queued counts as delivered here (it is never tried twice by both). DESK_MAIL_FILE catches it in the tests */
function alMail(string $to, string $subject, string $body): array {
    $r = smSend($to, $subject, $body, ['kind' => 'alert']); if (!empty($r['queued'])) $r['ok'] = true; return $r;
}
/** the short heads-up: what happened (a company's name, or "a new email in the Inbox"), never their words or address */
function alMailText(array $items): array {
    $L = []; foreach ($items as $x) $L[] = $x['kind'] === 'inbox' ? 'A new email came to the Peak Partnerships inbox.' : $x['text'] . '.';
    $n = count($items); $one = $n === 1;
    $subject = 'Peak desk: ' . ($one ? ($items[0]['kind'] === 'inbox' ? 'a new email in the Inbox' : $items[0]['text']) : $n . ' new emails');
    $body = implode("\n", array_values(array_unique($L))) . "\n\nOpen the desk to read and answer: " . (defined('DESK_URL') ? DESK_URL : 'https://traverseplatforms.com/peak-desk-28d38d/')
        . "\n\nYou get this because you turned on email alerts in the Peak desk (More, My email & booking link). Turn them off there.";
    return ['subject' => $subject, 'body' => $body];
}
/** deliver what is due: pushes now (outside quiet hours), the email heads-up at most every 10 minutes per person. Returns counts.
    Three steps (30 Nov): pick under alerts.lock, deliver with no lock held, write the outcome under alerts.lock. An alert queued while a
    delivery is under way waits for the next run; the queue is matched by key and person, never by position. */
function alertsFlush(?int $now = null): array {
    if (PHP_SAPI === 'cli') try { inSentLook(); } catch (Throwable $e) { error_log('peak desk sent items: ' . $e->getMessage()); }   /* 12 Dec: the 5-minute run reads the two Sent Items (at most every 4 minutes) */
    $now ??= inNow(); $out = ['push' => 0, 'mail' => 0, 'held' => 0, 'dropped' => 0, 'retry' => 0, 'failed' => 0];
    $run = fopen(DATA_DIR . '/alerts-run.lock', 'c'); if (!$run || !flock($run, LOCK_EX | LOCK_NB)) return $out + ['busy' => 1];
    $id = fn(array $x) => $x['k'] . "\x1f" . $x['who'];
    try {
        /* 1. what is due, per person (the lock is held only while alerts.json is read and written) */
        $plan = [];
        alEdit(function (array $A) use ($now, &$out, &$plan, $id) {
            $by = []; foreach ($A['q'] as $i => $x) $by[$x['who']][] = $i;
            foreach ($by as $who => $ix) {
                $P = alPrefs($who); $push = []; $mail = [];
                foreach ($ix as $i) {
                    $x = $A['q'][$i];
                    if ($x['at'] < $now - AL_KEEP) { $A['q'][$i]['push'] = $A['q'][$i]['mail'] = 1; $out['dropped']++; continue; }
                    if (!$x['push'] && (int) ($x['pnext'] ?? 0) <= $now) $push[] = $i;
                    if (!$x['mail'] && (int) ($x['mnext'] ?? 0) <= $now) $mail[] = $i;
                }
                if (($push || $mail) && $P['quiet'] && alQuiet($now)) { $out['held'] += count(array_unique(array_merge($push, $mail))); continue; }
                $pl = ['push' => [], 'mail' => null];
                if ($push) {
                    if (!alDevices($who)) { foreach ($push as $i) $A['q'][$i]['push'] = 1; }   /* no device: nothing to deliver */
                    else {
                        /* a retry goes only to the devices it missed; first tries go together, as one batch */
                        $groups = []; foreach ($push as $i) $groups[isset($A['q'][$i]['pdev']) ? implode(',', (array) $A['q'][$i]['pdev']) : '*'][] = $i;
                        foreach ($groups as $g => $gi) {
                            $it = array_map(fn($i) => $A['q'][$i], $gi); $n = count($it);
                            $text = $n === 1 ? $it[0]['text'] : $n . ' new: ' . implode('; ', array_slice(array_values(array_unique(array_map(fn($x) => $x['text'], $it))), 0, 3));
                            $url = $n === 1 ? $it[0]['url'] : (count(array_filter($it, fn($x) => $x['kind'] === 'inbox')) ? './#inbox' : $it[0]['url']);
                            $pl['push'][] = ['ids' => array_map($id, $it), 'text' => $text, 'url' => $url, 'tag' => $n === 1 ? substr(sha1($it[0]['k']), 0, 12) : 'peakdesk', 'only' => $g === '*' ? null : explode(',', $g)];
                            foreach ($gi as $i) $A['q'][$i]['ptry'] = (int) ($A['q'][$i]['ptry'] ?? 0) + 1;
                        }
                    }
                }
                if ($mail) {
                    $addr = $P['email'] ? alAddr($who) : '';
                    if ($addr === '') { foreach ($mail as $i) $A['q'][$i]['mail'] = 1; }
                    elseif ((int) ($A['mailLast'][$who] ?? 0) <= $now - AL_GAP) {
                        $pl['mail'] = ['ids' => array_map(fn($i) => $id($A['q'][$i]), $mail), 'to' => $addr] + alMailText(array_map(fn($i) => $A['q'][$i], $mail));
                        foreach ($mail as $i) $A['q'][$i]['mtry'] = (int) ($A['q'][$i]['mtry'] ?? 0) + 1;
                    } else $out['held'] += count($mail);
                }
                if ($pl['push'] || $pl['mail']) $plan[$who] = $pl;
            }
            $A['q'] = array_values(array_filter($A['q'], fn($x) => !($x['push'] && $x['mail'])));
            return $A;
        });
        if (!$plan) return $out;
        /* 2. deliver, nothing locked but this run */
        $res = [];
        foreach ($plan as $who => $pl) {
            foreach ($pl['push'] as $j => $pp) { $r = alPushTo((string) $who, $pp['text'], $pp['url'], $pp['tag'], $pp['only']); $out['push'] += $r['n']; $res[$who]['push'][$j] = $r['failed']; }
            if ($pl['mail']) { $r = alMail($pl['mail']['to'], $pl['mail']['subject'], $pl['mail']['body']); $res[$who]['mail'] = !empty($r['ok']);
                if (!empty($r['ok'])) $out['mail']++; else error_log('peak desk email alert not sent: ' . mb_substr((string) ($r['stage'] ?? ''), 0, 120)); }
        }
        /* 3. what went (by key and person: alerts queued meanwhile are untouched) */
        alEdit(function (array $A) use ($now, &$out, $plan, $res, $id) {
            $at = []; foreach ($A['q'] as $i => $x) $at[$id($x)] = $i;
            foreach ($plan as $who => $pl) {
                foreach ($pl['push'] as $j => $pp) {
                    $failed = $res[$who]['push'][$j] ?? [];
                    foreach ($pp['ids'] as $k) { if (!isset($at[$k])) continue; $i = $at[$k];
                        if (!$failed) { $A['q'][$i]['push'] = 1; unset($A['q'][$i]['pdev'], $A['q'][$i]['pnext']); continue; }
                        if ((int) ($A['q'][$i]['ptry'] ?? 0) >= AL_TRIES) { $A['q'][$i]['push'] = 1; $out['failed']++; continue; }
                        $A['q'][$i]['pdev'] = array_values($failed); $A['q'][$i]['pnext'] = $now + 120 * (int) $A['q'][$i]['ptry']; $out['retry']++;
                    }
                }
                if ($pl['mail']) {
                    $ok = !empty($res[$who]['mail']); if ($ok) $A['mailLast'][$who] = $now;
                    foreach ($pl['mail']['ids'] as $k) { if (!isset($at[$k])) continue; $i = $at[$k];
                        if ($ok) { $A['q'][$i]['mail'] = 1; unset($A['q'][$i]['mnext']); continue; }
                        if ((int) ($A['q'][$i]['mtry'] ?? 0) >= AL_TRIES) { $A['q'][$i]['mail'] = 1; $out['failed']++; continue; }
                        $A['q'][$i]['mnext'] = $now + 120 * (int) $A['q'][$i]['mtry']; $out['retry']++;
                    }
                }
            }
            $A['q'] = array_values(array_filter($A['q'], fn($x) => !($x['push'] && $x['mail'])));
            foreach ($A['mailLast'] as $k => $t) if ($t < $now - 86400) unset($A['mailLast'][$k]);
            return $A;
        });
    } finally {
        flock($run, LOCK_UN); fclose($run);
        try { if (function_exists('lkKick') && lkKick()) $out['lookups'] = 1; } catch (Throwable $e) { error_log('peak desk look-up kick: ' . $e->getMessage()); }   /* companies just added (2026-11-24) */
        try { if (function_exists('acKick') && acKick()) $out['autoclose'] = 1; } catch (Throwable $e) { error_log('peak desk autoclose kick: ' . $e->getMessage()); }
        try { if (function_exists('dsUnlock') && dsUnlock() !== null) $out['studio'] = 1; } catch (Throwable $e) { error_log('peak design unlock: ' . $e->getMessage()); }   /* 11 Dec phase 5: Cammie's studio opens when her interview is finished, if Matthew armed it (desk-design.php) */
        try { if (function_exists('smKick') && smKick()) $out['staffmail'] = 1; } catch (Throwable $e) { error_log('peak desk staff mail kick: ' . $e->getMessage()); }   /* 10 Dec .5: staff emails waiting to be tried again */   /* 8 Dec: the welcome and agreement after the deposit (desk-auto.php) */
        if ($out['push'] || $out['mail'] || $out['failed']) @file_put_contents(DATA_DIR . '/alerts.log', date('Y-m-d H:i', $now) . ' push ' . $out['push'] . ', email ' . $out['mail'] . ($out['held'] ? ', held ' . $out['held'] : '') . ($out['retry'] ? ', to try again ' . $out['retry'] : '') . ($out['failed'] ? ', gave up ' . $out['failed'] : '') . "\n", FILE_APPEND | LOCK_EX);
    }
    return $out;
}
/** a test alert to my own devices, now (More, Send me a test alert) */
function alTest(string $me): array {
    $n = alPush($me, 'Test alert: alerts are on for this device', './#inbox', 'peakdesk-test');
    return ['ok' => true, 'sent' => $n, 'devices' => count(alDevices($me))];
}
/* Hiring (2026-12-01): loaded wherever the desk's records are (the Peak email sender, the booking page), so deskInboxIn can keep a candidate's
   answers out of the shared Inbox, and the booking page's schedule sees the interviews (bkBusy) */
require_once __DIR__ . '/desk-hiring.php';
