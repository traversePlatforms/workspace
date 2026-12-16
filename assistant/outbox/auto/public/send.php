<?php
declare(strict_types=1);
/* Outbox automations: the sender layer (29 Nov 2026). Pluggable: each workspace picks a sender for opted-in email and, separately, a mailbox
 * for cold outreach. Matthew: build it now (an Amazon SES v2 adapter, plus the Microsoft 365 and Google Workspace mailbox path), ship it
 * DISABLED, test it with fake adapters. 16 Dec 2026: Amazon SES now really sends, for Peak's newsletters from Posts only (posts-nl.php; their own
 * switch, nlOn). Automations still cannot send: Live stays refused (api.php). Every gate in oaSendBlockers() must pass:
 *   1. OA_SENDING_IN_BUILD is false: no real adapter runs from this code, whatever the settings say.
 *   2. The automation must be Live, and Live is not reachable in this build (api.php refuses it).
 *   3. The workspace's own "sending on" switch, which only Matthew (the super user) can flip, and only once its sender is ready.
 *   4. A ready adapter: SES needs ~/.ssh/aws-ses.json (never printed, never in git) and a From address on the workspace's sending domain;
 *      a mailbox needs a connected mailbox (none is connected in this build).
 *   5. Cold outreach can NEVER use SES (AWS's policy bars unsolicited email and it would risk the whole account): only a mailbox adapter.
 * The only adapter that "sends" is the fake one, and it exists only under the test server (OA_FAKE_SENDER, a file it appends to). */
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const OA_SENDING_IN_BUILD = true;   /* 16 Dec 2026 (Matthew: "go ahead and switch it on"): the SES path is real. Each workspace's own switches still
   decide: Posts newsletters need nlOn; automations need "sending on" AND Live, which api.php still refuses, so no automation sends. */
const OA_ADAPTERS = [
    'none' => ['name' => 'No sender', 'cold' => true, 'optin' => true, 'mailbox' => false],
    'ses' => ['name' => 'Amazon SES (bulk, opted-in email only)', 'cold' => false, 'optin' => true, 'mailbox' => false],
    'graph' => ['name' => 'Microsoft 365 mailbox (Graph)', 'cold' => true, 'optin' => true, 'mailbox' => true],
    'google' => ['name' => 'Google Workspace mailbox (Gmail API)', 'cold' => true, 'optin' => true, 'mailbox' => true],
];
function oaSendDefaults(array $s): array {
    $s += ['on' => false, 'onBy' => '', 'onAt' => 0, 'nlOn' => false, 'nlOnBy' => '', 'nlOnAt' => 0, 'nlOnWhy' => '', 'adapter' => 'none', 'coldAdapter' => 'none', 'fromName' => '', 'fromEmail' => '', 'replyTo' => '',
        'domain' => '', 'mailFrom' => '', 'region' => 'us-east-1', 'configurationSet' => '', 'mailbox' => '', 'coldMailbox' => ''];
    if (!isset(OA_ADAPTERS[$s['adapter']])) $s['adapter'] = 'none';
    if (!isset(OA_ADAPTERS[$s['coldAdapter']]) || !OA_ADAPTERS[$s['coldAdapter']]['cold']) $s['coldAdapter'] = 'none';   /* SES is never a cold sender */
    return $s;
}
/** which adapter an automation would use: cold outreach only ever goes through a mailbox */
function oaAdapterFor(array $W, array $a): string { $S = $W['sending']; return ($a['kind'] ?? 'opted-in') === 'cold' ? (string) $S['coldAdapter'] : (string) $S['adapter']; }

/* ---- the AWS key: read only here, never printed, never sent to the page */
function oaSesKeyFile(): string { $e = obTestOk() ? (string) getenv('OA_SES_KEY') : ''; return $e !== '' ? $e : rtrim((string) (getenv('HOME') ?: (posix_getpwuid(posix_geteuid())['dir'] ?? '')), '/') . '/.ssh/aws-ses.json'; }
function oaSesKey(): ?array {
    $j = json_decode((string) @file_get_contents(oaSesKeyFile()), true);
    return is_array($j) && !empty($j['accessKeyId']) && !empty($j['secretAccessKey']) ? ['id' => (string) $j['accessKeyId'], 'secret' => (string) $j['secretAccessKey'], 'region' => (string) ($j['region'] ?? '')] : null;
}
/** a mailbox token for Graph or Gmail. None is connected in this build; the Peak sender's Microsoft connection stays its own. */
function oaMailboxToken(array $W, string $adapter): ?string { return null; }

/** why an adapter is not ready for this workspace (empty = ready). Never names a key. */
function oaAdapterBlockers(array $W, string $adapter, string $kind): array {
    $S = $W['sending']; $o = [];
    if ($adapter === 'none') return ['No sender chosen for ' . ($kind === 'cold' ? 'cold outreach' : 'opted-in email') . '.'];
    if (!isset(OA_ADAPTERS[$adapter])) return ['Unknown sender.'];
    if ($kind === 'cold' && !OA_ADAPTERS[$adapter]['cold']) return ['Cold outreach can never go through Amazon SES. Use a mailbox (Microsoft 365 or Google Workspace).'];
    $from = trim((string) $S['fromEmail']);
    if ($adapter === 'ses') {
        if (!oaSesKey()) $o[] = 'No AWS key file on the server (~/.ssh/aws-ses.json).';
        if (!filter_var($from, FILTER_VALIDATE_EMAIL)) $o[] = 'No From address.';
        $dom = strtolower(trim((string) $S['domain']));
        if ($dom === '') $o[] = 'No sending domain.'; elseif ($from !== '' && strtolower(substr(strrchr($from, '@') ?: '', 1)) !== $dom) $o[] = 'The From address is not on the sending domain (' . $dom . ').';
    } else {
        if (oaMailboxToken($W, $adapter) === null) $o[] = 'No ' . OA_ADAPTERS[$adapter]['name'] . ' is connected.';
        if (!filter_var(trim((string) ($kind === 'cold' ? $S['coldMailbox'] : $S['mailbox'])), FILTER_VALIDATE_EMAIL)) $o[] = 'No mailbox address.';
    }
    return $o;
}
/** every reason this email would not go out. The first is always there in this build. */
function oaSendBlockers(array $W, array $a, bool $fake = false): array {
    $o = [];
    if (!OA_SENDING_IN_BUILD && !$fake) $o[] = 'This build does not send: live sending is switched off in the code.';
    if (($a['state'] ?? '') !== 'Live') $o[] = 'The automation is not Live.';
    if (!empty($a['paused'])) $o[] = 'The automation is paused.';
    /* 16 Dec 2026: the newsletters from Posts have their own switch (nlOn), so switching them on never turns on an automation; automations
       keep the workspace's "sending on" (and Live, which api.php still refuses) */
    if (!empty($a['postsNl'])) { if (empty($W['sending']['nlOn'])) $o[] = 'Newsletter sending is off for this workspace (only Matthew can switch it on).'; }
    elseif (empty($W['sending']['on'])) $o[] = 'Sending is off for this workspace (only Matthew can switch it on).';
    if (!$fake) $o = array_merge($o, oaAdapterBlockers($W, oaAdapterFor($W, $a), (string) ($a['kind'] ?? 'opted-in')));
    elseif (($a['kind'] ?? '') === 'cold' && oaAdapterFor($W, $a) === 'ses') $o[] = 'Cold outreach can never go through Amazon SES.';
    if (trim((string) $W['address']) === '') $o[] = 'No postal address.';
    return $o;
}
function oaFakeOn(): bool { return obTestOk() && (string) getenv('OA_FAKE_SENDER') !== ''; }
/**
 * Hand one built message (oaMessage) to the workspace's sender. Returns {ok, adapter, error?}. Suppression is checked again here, last.
 * In this build: refused, unless the test server's fake adapter is on (then the message is appended to that file and nothing leaves the machine).
 */
function oaDeliver(array $W, array $a, array $person, array $msg, array $o = []): array {
    $adapter = oaAdapterFor($W, $a); $fake = oaFakeOn();
    $why = oaSendBlockers($W, $a, $fake);
    if (!oaSupOk((string) $W['id'])) $why[] = 'The suppression list could not be read: nothing is sent.';   /* fails closed (29 Nov 2026: no email to anyone who unsubscribed) */
    if (oaSupWhy(oaSup((string) $W['id']), $person) !== null || !empty($person['unsubscribed'])) $why[] = 'The person is unsubscribed or suppressed.';
    if ($why) return ['ok' => false, 'adapter' => $adapter, 'error' => $why[0], 'all' => $why];
    /* opens and clicks (7 Dec 2026, PK-45): every real send is noted and its links counted, here and only here, after every gate. A test send
       ($o['test']) goes untracked and is noted nowhere. */
    if (empty($o['test'])) $msg = oaTrackSend($W, $msg, (array) ($msg['meta'] ?? []) + ['a' => (string) ($a['id'] ?? ''), 'p' => (string) ($person['id'] ?? '')]);
    $mime = oaMime($msg);
    if ($fake) {
        $line = json_encode(['at' => obNow(), 'ws' => $W['id'], 'a' => $a['id'], 'adapter' => $adapter, 'to' => $msg['headers']['To'], 'subject' => $msg['subject'], 'headers' => $msg['headers'], 'bytes' => strlen($mime)], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        file_put_contents((string) getenv('OA_FAKE_SENDER'), $line . "\n", FILE_APPEND | LOCK_EX);
        return ['ok' => true, 'adapter' => 'fake (' . $adapter . ')', 'trackId' => (string) ($msg['trackId'] ?? '')];
    }
    if ($adapter === 'ses') {   /* 16 Dec 2026: the real send, Amazon SES v2 with the raw MIME (List-Unsubscribe and One-Click go with it) */
        $r = oaSesSend($W, $mime, trim((string) ($person['email'] ?? '')));
        if (!empty($r['ok'])) return ['ok' => true, 'adapter' => 'ses', 'trackId' => (string) ($msg['trackId'] ?? '')];
        oaTrackFail((string) $W['id'], (string) ($msg['trackId'] ?? ''));
        return ['ok' => false, 'adapter' => 'ses', 'error' => (string) $r['error'], 'retry' => !empty($r['retry'])];
    }
    oaTrackFail((string) $W['id'], (string) ($msg['trackId'] ?? ''));
    return ['ok' => false, 'adapter' => $adapter, 'error' => 'No ' . (OA_ADAPTERS[$adapter]['name'] ?? $adapter) . ' sending in this build.'];   /* the mailbox adapters stay unsent */
}
/** one email through Amazon SES (SendEmail v2, raw). {ok} or {ok:false, error, retry}: retry = throttled, Amazon's own fault or no answer,
 *  so the sender stops this run and tries that person again next run (nobody is marked as sent who was not). Never prints or returns a key. */
function oaSesSend(array $W, string $mime, string $to): array {
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return ['ok' => false, 'error' => 'No email address.', 'retry' => false];
    $key = oaSesKey(); if (!$key) return ['ok' => false, 'error' => 'No AWS key file on the server.', 'retry' => false];
    $q = oaSesRequest($W, $mime, $key, $to, time());
    static $ch = null; if ($ch === null) $ch = curl_init(); else curl_reset($ch);   /* one connection kept open between emails */
    $h = []; foreach ($q['headers'] as $k => $v) if (strtolower((string) $k) !== 'host') $h[] = $k . ': ' . $v;
    curl_setopt_array($ch, [CURLOPT_URL => $q['url'], CURLOPT_POST => true, CURLOPT_POSTFIELDS => $q['body'], CURLOPT_HTTPHEADER => $h, CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS]);
    $body = curl_exec($ch); $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    if (!is_string($body)) return ['ok' => false, 'error' => 'Amazon SES did not answer.', 'retry' => true];
    $j = json_decode($body, true); $j = is_array($j) ? $j : [];
    if ($code === 200 && !empty($j['MessageId'])) return ['ok' => true, 'id' => (string) $j['MessageId']];
    $m = (string) ($j['message'] ?? $j['Message'] ?? ''); $t = (string) ($j['__type'] ?? '');
    $retry = $code === 429 || $code >= 500 || $code === 0 || stripos($t . ' ' . $m, 'throttl') !== false || stripos($m, 'rate exceeded') !== false || stripos($t, 'TooManyRequests') !== false;
    return ['ok' => false, 'error' => 'Amazon SES refused it (' . $code . ($m !== '' ? ': ' . mb_substr(preg_replace('/\s+/', ' ', $m), 0, 200) : '') . ').', 'retry' => $retry];
}

/* ================================================================ the adapters' requests (built, signed and tested; never sent from this build) */
/** AWS Signature Version 4. Returns the Authorization header value. */
function oaSigV4(string $method, string $url, array $headers, string $payload, string $keyId, string $secret, string $region, string $service, string $amzDate): string {
    $u = parse_url($url); $path = $u['path'] ?? '/'; if ($path === '') $path = '/';
    $path = implode('/', array_map(fn($s) => rawurlencode(rawurldecode($s)), explode('/', $path)));
    $q = []; parse_str($u['query'] ?? '', $qq); foreach ($qq as $k => $v) $q[rawurlencode((string) $k)] = rawurlencode((string) $v); ksort($q, SORT_STRING);
    $qs = implode('&', array_map(fn($k, $v) => $k . '=' . $v, array_keys($q), $q));
    $h = []; foreach ($headers as $k => $v) $h[strtolower($k)] = trim(preg_replace('/\s+/', ' ', (string) $v)); ksort($h, SORT_STRING);
    $canonH = ''; foreach ($h as $k => $v) $canonH .= $k . ':' . $v . "\n"; $signed = implode(';', array_keys($h));
    $creq = implode("\n", [$method, $path, $qs, $canonH, $signed, hash('sha256', $payload)]);
    $day = substr($amzDate, 0, 8); $scope = "$day/$region/$service/aws4_request";
    $sts = "AWS4-HMAC-SHA256\n$amzDate\n$scope\n" . hash('sha256', $creq);
    $k = hash_hmac('sha256', 'aws4_request', hash_hmac('sha256', $service, hash_hmac('sha256', $region, hash_hmac('sha256', $day, 'AWS4' . $secret, true), true), true), true);
    return "AWS4-HMAC-SHA256 Credential=$keyId/$scope, SignedHeaders=$signed, Signature=" . hash_hmac('sha256', $sts, $k);
}
/** SES v2 SendEmail with the raw MIME message. Returns {method, url, headers, body}: a request, not a send. */
function oaSesRequest(array $W, string $mime, array $key, string $to, int $ts): array {
    $S = $W['sending']; $region = (string) ($key['region'] !== '' ? $key['region'] : $S['region']); $host = 'email.' . $region . '.amazonaws.com';
    /* 16 Dec 2026 (Matthew's test copies showed "newsletter@..." with no name): with Raw content SES writes FromEmailAddress over the From
       header, so it gets the message's own From header exactly, display name and all ("Peak Pickleball" <newsletter@...>) */
    $hp = strstr($mime, "\r\n\r\n", true); $fromHdr = is_string($hp) && preg_match('/^From: ([^\r\n]+)/m', $hp, $fm) ? trim($fm[1]) : '';
    $body = ['FromEmailAddress' => $fromHdr !== '' && str_contains($fromHdr, '<' . (string) $S['fromEmail'] . '>') ? $fromHdr : (string) $S['fromEmail'], 'Destination' => ['ToAddresses' => [$to]], 'Content' => ['Raw' => ['Data' => base64_encode($mime)]]];
    $body['ConfigurationSetName'] = (string) $S['configurationSet'] !== '' ? (string) $S['configurationSet'] : OA_SES_CONFIG_SET;   /* bounce + complaint events (3 Dec 2026) */
    $body['EmailTags'] = [['Name' => 'ws', 'Value' => (string) $W['id']]];   /* the event names the workspace it came from */
    $json = (string) json_encode($body, JSON_UNESCAPED_SLASHES); $amz = gmdate('Ymd\THis\Z', $ts); $url = 'https://' . $host . '/v2/email/outbound-emails';
    $hd = ['Content-Type' => 'application/json', 'Host' => $host, 'X-Amz-Date' => $amz, 'X-Amz-Content-Sha256' => hash('sha256', $json)];
    $hd['Authorization'] = oaSigV4('POST', $url, $hd, $json, $key['id'], $key['secret'], $region, 'ses', $amz);
    return ['method' => 'POST', 'url' => $url, 'headers' => $hd, 'body' => $json];
}
/** Microsoft Graph sendMail with the MIME message (base64, text/plain), as the Peak sender does. A request, not a send. */
function oaGraphRequest(string $mailbox, string $mime, string $token): array {
    return ['method' => 'POST', 'url' => 'https://graph.microsoft.com/v1.0/users/' . rawurlencode($mailbox) . '/sendMail', 'headers' => ['Authorization' => 'Bearer ' . $token, 'Content-Type' => 'text/plain'], 'body' => base64_encode($mime)];
}
/** Gmail API users.messages.send with the MIME message (base64url). A request, not a send. */
function oaGmailRequest(string $mime, string $token): array {
    return ['method' => 'POST', 'url' => 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send', 'headers' => ['Authorization' => 'Bearer ' . $token, 'Content-Type' => 'application/json'], 'body' => (string) json_encode(['raw' => rtrim(strtr(base64_encode($mime), '+/', '-_'), '=')])];
}
/** what the page shows about sending for a workspace: the choices and what is still missing. Never a key. */
function oaSendView(array $W, ?array $u): array {
    $S = $W['sending'];
    return ['on' => !empty($S['on']), 'onBy' => (string) $S['onBy'], 'onAt' => (int) $S['onAt'], 'inBuild' => OA_SENDING_IN_BUILD, 'canSwitch' => !empty($u['super']),
        'adapters' => array_map(fn($k, $x) => ['id' => $k, 'name' => $x['name'], 'cold' => $x['cold']], array_keys(OA_ADAPTERS), OA_ADAPTERS),
        'settings' => array_intersect_key($S, array_flip(['adapter', 'coldAdapter', 'fromName', 'fromEmail', 'replyTo', 'domain', 'mailFrom', 'region', 'configurationSet', 'mailbox', 'coldMailbox'])),
        'missing' => oaAdapterBlockers($W, (string) $S['adapter'], 'opted-in'), 'missingCold' => $S['coldAdapter'] === 'none' ? [] : oaAdapterBlockers($W, (string) $S['coldAdapter'], 'cold'),
        'sesKey' => oaSesKey() !== null,
        'dns' => (string) $S['domain'] === '' ? [] : [
            ['name' => 'DKIM', 'what' => 'Three CNAME records from SES (Easy DKIM) on ' . $S['domain'], 'state' => 'not checked'],
            ['name' => 'MAIL FROM', 'what' => 'MX and SPF TXT on ' . ((string) $S['mailFrom'] !== '' ? $S['mailFrom'] : 'bounce.' . $S['domain']), 'state' => 'not checked'],
            ['name' => 'DMARC', 'what' => '_dmarc on the root domain (p=none to start)', 'state' => 'not checked']]];
}

/* ================================================================ bounces and complaints back from Amazon (3 Dec 2026)
 * SES -> SNS topic -> ses-events.php. Each message is checked against Amazon's signature and our own topic; a hard bounce or a complaint
 * puts the address on that workspace's suppression list (any "no" wins, nobody is taken off). A soft bounce is only logged. The workspace
 * comes from the "ws" tag oaSesRequest() puts on every email; without one, from the From address's domain. AWS's own account-level
 * suppression list (bounces + complaints) is on as well. Addresses are never logged, only counted (the list keeps a sha256). */
const OA_SES_CONFIG_SET = 'traverse-outbox';
const OA_SNS_TOPICS = ['arn:aws:sns:us-east-2:154648810708:traverse-ses-events'];
function oaSnsTopics(): array { $e = obTestOk() ? (string) getenv('OA_SNS_TOPIC') : ''; return $e !== '' ? [$e] : OA_SNS_TOPICS; }
/** true when $url is an Amazon SNS address (certificates, subscribe links) */
function oaSnsHostOk(string $url): bool {
    $u = parse_url($url); if (!is_array($u) || preg_match('/[\x00-\x20]/', $url)) return false;   /* no user:pass@, no odd port, no stray space or line break (4 Dec 2026) */
    return ($u['scheme'] ?? '') === 'https' && !isset($u['user']) && !isset($u['pass']) && (int) ($u['port'] ?? 443) === 443 && (bool) preg_match('/^sns\.[a-z0-9-]+\.amazonaws\.com\z/', (string) ($u['host'] ?? ''));
}
/** a signing certificate's address: Amazon's SNS host and a plain /<name>.pem, nothing after it. Without this, anyone who knew our topic's name
 *  could have one certificate fetched and kept under any number of ?x=1, ?x=2 addresses, each a call out and a new file (4 Dec 2026). */
function oaSnsCertUrlOk(string $url): bool { $u = parse_url($url); return oaSnsHostOk($url) && !isset($u['query']) && !isset($u['fragment']) && (bool) preg_match('/^\/[A-Za-z0-9._-]+\.pem\z/', (string) ($u['path'] ?? '')); }
/** the signing certificate: Amazon's, fetched once and kept; under the test server a local file (OA_SNS_CERT) */
function oaSnsCert(string $url): ?string {
    if (!oaSnsCertUrlOk($url)) return null;   /* checked first, under the test server too */
    if (obTestOk() && (string) getenv('OA_SNS_CERT') !== '') return (string) @file_get_contents((string) getenv('OA_SNS_CERT')) ?: null;
    $f = oaData() . '/sns-certs/' . hash('sha256', $url) . '.pem';
    if (is_file($f)) return (string) file_get_contents($f);
    $pem = function_exists('oaSnsGet') ? oaSnsGet($url) : null;   /* only ses-events.php can fetch, and only from Amazon's SNS addresses */
    if (!is_string($pem) || !str_contains($pem, 'BEGIN CERTIFICATE')) return null;
    @mkdir(dirname($f), 0700, true); @file_put_contents($f, $pem, LOCK_EX); @chmod($f, 0600); return $pem;
}
/** is this an SNS message from our topic, signed by Amazon? */
function oaSnsVerify(array $m): bool {
    $type = (string) ($m['Type'] ?? '');
    if (!in_array((string) ($m['TopicArn'] ?? ''), oaSnsTopics(), true)) return false;
    $keys = $type === 'Notification' ? ['Message', 'MessageId', 'Subject', 'Timestamp', 'TopicArn', 'Type']
        : (in_array($type, ['SubscriptionConfirmation', 'UnsubscribeConfirmation'], true) ? ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type'] : null);
    if (!$keys) return false;
    $str = ''; foreach ($keys as $k) { if (!isset($m[$k])) { if ($k === 'Subject') continue; return false; } if (!is_string($m[$k])) return false; $str .= $k . "\n" . $m[$k] . "\n"; }
    foreach (['SigningCertURL', 'Signature'] as $k) if (!is_string($m[$k] ?? null)) return false;   /* every signed field is text (4 Dec 2026) */
    $pem = oaSnsCert((string) ($m['SigningCertURL'] ?? '')); if ($pem === null) return false;
    $sig = base64_decode((string) ($m['Signature'] ?? ''), true); if ($sig === false) return false;
    return openssl_verify($str, $sig, $pem, ((string) ($m['SignatureVersion'] ?? '1')) === '2' ? OPENSSL_ALGO_SHA256 : OPENSSL_ALGO_SHA1) === 1;
}
/** which workspaces an SES event belongs to: the ws tag, else every workspace sending from the From address's domain */
function oaSesEventWs(array $mail): array {
    $tag = (string) (($mail['tags']['ws'][0] ?? '') ?: '');
    if ($tag !== '' && preg_match('/^[a-z0-9-]+$/', $tag) && oaWs($tag)) return [$tag];
    $from = (string) ($mail['source'] ?? ''); if (preg_match('/<([^>]+)>/', $from, $mm)) $from = $mm[1];
    $dom = strtolower(substr(strrchr($from, '@') ?: '', 1)); if ($dom === '') return [];
    $o = []; foreach (oaWsIds() as $id) { $w = oaWs($id); $d = strtolower(trim((string) ($w['sending']['domain'] ?? ''))); if ($d !== '' && ($dom === $d || str_ends_with($dom, '.' . $d) || str_ends_with($d, '.' . $dom))) $o[] = $id; }
    return $o;
}
/** one SES event (a configuration-set event or an identity notification). Returns {kind, added, ws} */
function oaSesEvent(array $e): array {
    $kind = (string) ($e['eventType'] ?? $e['notificationType'] ?? ''); $mail = (array) ($e['mail'] ?? []);
    $emails = []; $why = '';
    if ($kind === 'Bounce') {
        $b = (array) ($e['bounce'] ?? []); $bt = (string) ($b['bounceType'] ?? '');
        if ($bt !== 'Permanent') { oaSesEventLog(['kind' => 'soft bounce', 'type' => $bt . '/' . (string) ($b['bounceSubType'] ?? ''), 'n' => count((array) ($b['bouncedRecipients'] ?? []))]); return ['kind' => 'soft bounce', 'added' => 0, 'ws' => []]; }
        foreach ((array) ($b['bouncedRecipients'] ?? []) as $r) $emails[] = (string) ($r['emailAddress'] ?? '');
        $why = 'bounced (address does not exist or refuses mail)';
    } elseif ($kind === 'Complaint') {
        foreach ((array) (($e['complaint'] ?? [])['complainedRecipients'] ?? []) as $r) $emails[] = (string) ($r['emailAddress'] ?? '');
        $why = 'marked our email as spam';
    } else { oaSesEventLog(['kind' => $kind !== '' ? $kind : 'unknown', 'n' => 0]); return ['kind' => $kind, 'added' => 0, 'ws' => []]; }
    $emails = array_values(array_filter($emails, fn($x) => filter_var($x, FILTER_VALIDATE_EMAIL)));
    $ws = oaSesEventWs($mail); $added = 0;
    foreach ($ws as $id) { $n = oaSupAdd($id, [], $emails, $why, 'Amazon SES'); $added += $n; if ($n) oaLog($id, ['by' => 'Amazon SES', 'what' => $n . ' ' . ($n === 1 ? 'address' : 'addresses') . ' ' . $why . ': on the suppression list']); }
    oaSesEventLog(['kind' => strtolower($kind), 'n' => count($emails), 'added' => $added, 'ws' => $ws]);
    return ['kind' => strtolower($kind), 'added' => $added, 'ws' => $ws];
}
/** the account-wide event log (counts only, never an address) */
function oaSesEventLog(array $row): void { $f = oaData() . '/ses-events.jsonl'; @file_put_contents($f, json_encode($row + ['at' => obNow()], JSON_UNESCAPED_SLASHES) . "\n", FILE_APPEND | LOCK_EX); @chmod($f, 0600); }
