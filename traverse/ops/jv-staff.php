<?php
/* J.A.R.V.I.S. acting in Sixfold 365 AS the signed-in staff member who wrote in the chat (12 Dec 2026, Matthew: "You can add the jen tool").
 * Since the access review that morning, Jen's and Brad's chats run in a confined session (traverse/ops/help-watch-cloud.sh): until now it could
 * only answer how-to questions and hand every record change to Matthew. This is that session's one tool, the Sixfold twin of Peak's
 * `php desk.php as`. Lives on the server as sixfold-tools/jv-staff.php; the session reaches it only through ./jv-sixfold.sh, which the
 * watcher writes into the session's folder with the ticket's server-stamped writer baked in (never a name the model chooses).
 *
 *   php jv-staff.php as "<Name>" <action> [--yes] [--ticket=<id>] < body.json     one action of the app's own API, as that person
 *   php jv-staff.php as "<Name>" find "<words>"                                     their leads and customers that match, short rows
 *
 * How it acts: the app's own rounds.php runs the action in a separate PHP process signed in as that person, exactly as their phone is (a
 * session for their code; rounds.php itself then looks the name and role up in the current list, applies a sign-out by an admin, and runs
 * every permission check it has: role, ownerHide() for Jen "admin minus his data", webHide(), superPrivate()). Not SIXFOLD_CLI: that would
 * make ownerOnly() true (super powers). Their sign-in on their phone is left alone, and the signed-in list gets no extra line.
 * Never: Matthew, a super account, Claude Check / Fable, a test login, or a name that matches no one or more than one person.
 * Only the actions below. Reads run at once. A change without --yes prints what it would do and changes nothing; the chat asks the person
 * and runs it again with --yes only after they said yes. Never: anything that emails or texts a customer, takes, charges, records or
 * refunds money, deletes or cancels (del), accounts, codes, roles, settings, prices, imports, exports, deploys. A lead, job, walk or
 * customer must be one the person can see in their own Pipeline (Matthew's leads never are), so his data stays his.
 * Backstop: the acting process has no way to send an email or reach Square or Stripe (disable_functions: the SMTP socket, mail(), curl,
 * process execution); an action that tried would stop with an error rather than send.
 * Every change (and every refusal of one) goes in sixfold-data/rounds/jv-staff.log with the person's name, the ticket and the body.
 * Exit: 0 done (or a read, or a preview), 1 the app said no, 2 bad use, 3 REFUSED (pass it to Matthew). */
if (PHP_SAPI !== 'cli') exit;

const JVS_READ = ['me', 'leads', 'customers', 'jobs', 'jobday', 'schedview', 'myjobs', 'myschedule', 'quotes', 'deskwalks', 'deskday', 'followup', 'tosched'];
/* the change, in words, for the preview; and where its target is: lead (body id = a lead), job (body job), jobid (body id = a job, or a new
   one on body lead), walk (body id = a walk, or a new one on body lead), customer (body id = a customer, or a new one on body lead), none */
const JVS_WRITE = [
    'leadadd' => ['add a new lead', 'new'], 'leadcontact' => ['change a lead\'s name, phone, email or address', 'lead'],
    'leadfollow' => ['set a lead\'s follow-up', 'lead'], 'leadoutcome' => ['record how a call went', 'lead'], 'leadstatus' => ['change a lead\'s status', 'lead'],
    'leadtry' => ['log a call or text try', 'lead'], 'leadunreach' => ['mark a lead could not be reached (or bring it back)', 'lead'],
    'leadrecall' => ['set a call-back date', 'lead'], 'leadtown' => ['set a lead\'s town', 'lead'], 'leadremove' => ['Remove a lead (kept, never deleted)', 'lead'],
    'leadquote' => ['save the quote they gave', 'lead'], 'qwon' => ['mark "They said yes"', 'lead'],
    'customersave' => ['add or change a customer', 'customer'],
    'jobsave' => ['book, move or change a job', 'jobid'], 'jobcnote' => ['add a note to a job', 'job'], 'fubook' => ['book a follow-up service from a job', 'job'],
    'jobblockadd' => ['block time on a crew\'s schedule', 'none'], 'deskwalk' => ['book or change a walk', 'walk'],
];
/* what is never done here, and why (the rest that is not listed is refused too, as "not one of the things I can do for you here") */
const JVS_NEVER = [
    'mailsend' => 'sending an email', 'receiptmail' => 'emailing a receipt', 'followupsend' => 'sending a customer email', 'fqsend' => 'sending a quote',
    'a365quote' => 'sending the customer form', 'a365sign' => 'the customer form', 'signsend' => 'sending for a signature', 'smssend' => 'sending a text',
    'deprem' => 'deposit reminders', 'depremtest' => 'deposit reminders', 'nltest' => 'the newsletter', 'nlapprove' => 'the newsletter', 'nlpost' => 'the newsletter',
    'jobcharge' => 'charging a card', 'jobpaylink' => 'a pay link', 'jobpaid' => 'recording a payment', 'jobpart' => 'a payment', 'billingrefund' => 'a refund',
    'squarecheck' => 'Square', 'squareconfirm' => 'Square', 'payments' => 'payments', 'paymentsexport' => 'payments', 'money' => 'money',
    'aftercaremark' => 'aftercare charges', 'jobdone' => 'closing a job (it settles payment)', 'jobblockdel' => 'deleting', 'custdocdel' => 'deleting',
    'accountadd' => 'accounts', 'accountedit' => 'accounts', 'accountcode' => 'sign-in codes', 'accountremove' => 'accounts', 'accountsignout' => 'accounts',
    'accountrestore' => 'accounts', 'accountresend' => 'accounts', 'acctflag' => 'accounts', 'permset' => 'permissions', 'pwset' => 'passwords',
    'a365pricingset' => 'prices', 'prcset' => 'prices', 'costsset' => 'prices', 'companyset' => 'settings', 'mailset' => 'email settings',
    'customerimport' => 'imports', 'leadimport' => 'imports', 'customersexport' => 'downloads', 'export' => 'downloads', 'backup' => 'backups',
    'signin' => 'signing in', 'signout' => 'signing out', 'helpsend' => 'the chat', 'helpclose' => 'the chat',
];
const JVS_NO_KEYS = ['del' => 'deleting or canceling', 'pay' => 'payments', 'came' => 'taking over one of Matthew\'s leads'];
const JVS_OFF_FUNCS = 'stream_socket_client,fsockopen,pfsockopen,mail,curl_init,curl_exec,curl_multi_init,curl_multi_exec,proc_open,popen,exec,shell_exec,system,passthru,pcntl_exec';

function jvsRoot(): string { $r = (string) getenv('JVS_ROOT'); return $r !== '' ? $r : getenv('HOME') . '/www/traverseplatforms.com'; }   /* JVS_ROOT: the tests' throwaway install only */
function jvsSay(string $s): void { echo $s, "\n"; }
function jvsRefuse(string $m, array $log = []): never { if ($log) jvsLog($log + ['refused' => $m]); echo 'REFUSED: ', $m, "\n"; exit(3); }
function jvsLog(array $row): void {
    $f = jvsRoot() . '/sixfold-data/rounds/jv-staff.log';
    @file_put_contents($f, json_encode(['at' => time()] + $row, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);
}
/* who may be acted for: the same people list rounds.php builds (its codes file, then the app's accounts: removed, renamed, added). One
   person, by their exact current name; never a super line, Matthew's name, Claude Check / Fable or a test login. Returns [code, name, role]. */
function jvsPerson(string $name): array {
    $name = trim(preg_replace('/\s+/', ' ', $name));
    if (!preg_match('/^[A-Za-z][A-Za-z .\'-]{1,40}$/D', $name)) jvsRefuse('this conversation\'s writer cannot be acted for here');
    if (strcasecmp($name, 'Matthew Sharpe') === 0 || preg_match('/^(claude|fable)\b/i', $name) || preg_match('/\b(test|tester|practice)\b/i', $name)) jvsRefuse('never for ' . $name . ' here');
    $root = jvsRoot(); $cf = $root . '/sixfold-private/rounds-codes.php';
    if (!is_readable($cf)) jvsRefuse('the app is not set up here');
    $cfg = (array) (require $cf); $people = (array) ($cfg['people'] ?? []); $key = (string) ($cfg['session_key'] ?? '');
    $af = $root . '/sixfold-private/rounds-accounts.json'; $acct = is_file($af) ? json_decode((string) file_get_contents($af), true) : [];
    if (!is_array($acct)) jvsRefuse('the accounts cannot be read just now');
    $cid = fn(string $c) => substr(hash_hmac('sha256', 'code|' . $c, $key), 0, 20);
    $list = $people;
    foreach ($people as $c => $who) {
        $id = $cid((string) $c);
        if (isset($acct['off'][$id])) { unset($list[$c]); continue; }
        if (isset($acct['over'][$id]) && is_array($acct['over'][$id])) $list[$c] = [(string) $acct['over'][$id][0], (string) $acct['over'][$id][1]];
    }
    foreach ((array) ($acct['people'] ?? []) as $c => $p) if (is_array($p) && !isset($people[$c])) $list[(string) $c] = [(string) ($p[0] ?? ''), (string) ($p[1] ?? 'crew')];
    $hit = [];
    foreach ($list as $c => $who) if (is_array($who) && strcasecmp(trim((string) ($who[0] ?? '')), $name) === 0) $hit[] = [(string) $c, trim((string) $who[0]), (string) ($who[1] ?? 'crew')];
    if (count($hit) !== 1) jvsRefuse(count($hit) ? 'more than one sign-in is called ' . $name : 'no one signs in as ' . $name);
    if ($hit[0][2] === 'super') jvsRefuse('never for a super admin');
    return $hit[0];
}

/* ---- the acting process: rounds.php, signed in as the person, one action -------------------------------------------------------------- */
/* php://input in a command-line PHP is empty; this hands rounds.php the body the way the web server would. Only php://input is served. */
final class JvsInput {
    public static string $data = ''; public $context; private int $p = 0;
    public function stream_open(string $path, string $mode, int $o, ?string &$opened): bool { $this->p = 0; return strtolower($path) === 'php://input'; }
    public function stream_read(int $n): string { $r = (string) substr(self::$data, $this->p, $n); $this->p += strlen($r); return $r; }
    public function stream_eof(): bool { return $this->p >= strlen(self::$data); }
    public function stream_stat(): array { return ['size' => strlen(self::$data)]; }
    public function stream_close(): void {}
}
if (($argv[1] ?? '') === '--inner') {
    foreach (explode(',', JVS_OFF_FUNCS) as $fn) if (function_exists($fn)) { fwrite(STDERR, "JVS-WHO {\"error\":\"the sending backstop is off\"}\n"); exit(3); }
    [$code, $nm, $rl] = jvsPerson((string) getenv('JVS_NAME'));
    $act = (string) getenv('JVS_ACTION'); $method = getenv('JVS_METHOD') === 'POST' ? 'POST' : 'GET';
    $get = json_decode((string) getenv('JVS_GET'), true); $get = is_array($get) ? array_filter($get, 'is_string') : [];
    $root = jvsRoot(); $cfg = (array) (require $root . '/sixfold-private/rounds-codes.php'); $key = (string) $cfg['session_key'];
    $b64u = fn(string $s) => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
    $pl = $b64u(json_encode(['n' => $nm, 'r' => $rl, 'c' => substr(hash_hmac('sha256', 'code|' . $code, $key), 0, 20), 'exp' => time() + (int) ($cfg['session_days'] ?? 45) * 86400, 'j' => bin2hex(random_bytes(4))], JSON_UNESCAPED_SLASHES));
    $tok = $pl . '.' . $b64u(hash_hmac('sha256', $pl, $key, true)); unset($code, $cfg, $key);
    $_COOKIE = ['sfr' => $tok]; $_GET = ['action' => $act] + $get; $_REQUEST = $_GET; $_POST = [];
    $_SERVER['REQUEST_METHOD'] = $method; $_SERVER['REMOTE_ADDR'] = '127.0.0.9'; $_SERVER['HTTP_USER_AGENT'] = 'J.A.R.V.I.S. for ' . $nm;
    JvsInput::$data = $method === 'POST' ? (string) stream_get_contents(STDIN) : '';
    stream_wrapper_unregister('php'); stream_wrapper_register('php', 'JvsInput');
    $tag = substr(hash('sha256', 'sid|' . $tok), 0, 20);
    register_shutdown_function(function () use ($tag, $nm) {
        /* no extra line in their signed-in list (rounds.php adds one for a sign-in it has not seen); then who it ran as, for the caller */
        if (function_exists('sessEdit')) sessEdit(function ($a) use ($tag) { unset($a['s'][$tag]); return $a; });
        fwrite(STDERR, "\nJVS-WHO " . json_encode(['me' => (string) ($GLOBALS['me'] ?? ''), 'role' => (string) ($GLOBALS['role'] ?? ''), 'super' => !empty($GLOBALS['isSuper']),
            'viewing' => !empty($GLOBALS['viewing']), 'cli' => defined('SIXFOLD_CLI'), 'want' => $nm]) . "\n");
    });
    require $root . '/public_html/api/rounds.php';
    exit(0);
}

/* run one action as the person; [the app's answer (array or null), raw text, who it ran as] */
function jvsRun(string $name, string $act, string $method, array $get = [], string $body = ''): array {
    $cmd = [PHP_BINARY, '-d', 'disable_functions=' . JVS_OFF_FUNCS, '-d', 'display_errors=stderr', '-d', 'memory_limit=1024M', __FILE__, '--inner'];
    $env = ['JVS_NAME' => $name, 'JVS_ACTION' => $act, 'JVS_METHOD' => $method, 'JVS_GET' => json_encode((object) $get), 'HOME' => (string) getenv('HOME'), 'PATH' => (string) getenv('PATH')]
        + (getenv('JVS_ROOT') ? ['JVS_ROOT' => (string) getenv('JVS_ROOT')] : []);
    $p = proc_open($cmd, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null, $env);
    if (!is_resource($p)) return [null, '', []];
    fwrite($pipes[0], $body); fclose($pipes[0]);
    $out = (string) stream_get_contents($pipes[1]); $err = (string) stream_get_contents($pipes[2]); fclose($pipes[1]); fclose($pipes[2]); proc_close($p);
    $who = []; if (preg_match('/^JVS-WHO (\{.*\})$/m', $err, $m)) $who = (array) json_decode($m[1], true);
    if (preg_match('/^REFUSED: (.*)$/m', $out, $m2)) jvsRefuse($m2[1]);
    $j = json_decode($out, true);
    return [is_array($j) ? $j : null, $out, $who];
}
function jvsWhoOk(array $who, string $name): bool {
    return ($who['me'] ?? '') !== '' && strcasecmp((string) $who['me'], $name) === 0 && empty($who['super']) && empty($who['viewing']) && empty($who['cli'])
        && strcasecmp((string) $who['me'], 'Matthew Sharpe') !== 0;
}
/* a job's, a walk's lead, from the app's own logs (the last row that names one) */
function jvsLeadOf(string $file, string $id): string {
    $lead = ''; $fh = @fopen(jvsRoot() . '/sixfold-data/rounds/' . $file, 'r'); if (!$fh) return '';
    while (($l = fgets($fh)) !== false) { if (strpos($l, $id) === false) continue; $r = json_decode($l, true); if (is_array($r) && ($r['id'] ?? '') === $id && !empty($r['lead'])) $lead = (string) $r['lead']; }
    fclose($fh); return $lead;
}

/* ---- the command ---------------------------------------------------------------------------------------------------------------------- */
$args = array_slice($argv, 1); $yes = in_array('--yes', $args, true); $ticket = '';
foreach ($args as $a) if (preg_match('/^--ticket=([A-Za-z0-9_-]{1,40})$/D', $a, $m)) $ticket = $m[1];
$args = array_values(array_filter($args, fn($a) => $a !== '--yes' && !str_starts_with($a, '--ticket=')));
if (($args[0] ?? '') !== 'as' || count($args) < 3) { fwrite(STDERR, "use: php jv-staff.php as \"<Name>\" <action> [--yes] [--ticket=<id>] < body.json\n     php jv-staff.php as \"<Name>\" find \"<words>\"\n"); exit(2); }
foreach ($args as $a) if (str_starts_with($a, '--')) { fwrite(STDERR, "unknown option $a\n"); exit(2); }
[, $name, $act] = $args;
if (!preg_match('/^[a-z0-9]{2,24}$/D', $act)) { fwrite(STDERR, "an action is one word\n"); exit(2); }
if ($act !== 'find' && count($args) !== 3) { fwrite(STDERR, "one action, the body on stdin, nothing else\n"); exit(2); }
[, $name] = jvsPerson($name);
$L = ['as' => $name, 'action' => $act, 'ticket' => $ticket];
if (isset(JVS_NEVER[$act])) jvsRefuse(JVS_NEVER[$act] . ' stays with Matthew', $L);
if ($act !== 'find' && !in_array($act, JVS_READ, true) && !isset(JVS_WRITE[$act])) jvsRefuse('"' . $act . '" is not one of the things J.A.R.V.I.S. can do here', $L);

/* who it runs as, checked before anything else: rounds.php's own answer for this sign-in */
[$me, , $who] = jvsRun($name, 'me', 'GET');
if (!is_array($me) || empty($me['ok']) || !jvsWhoOk($who, $name)) jvsRefuse('the app did not sign in as ' . $name . (is_array($me) && isset($me['error']) ? ' (' . $me['error'] . ')' : ''), $L);

if ($act === 'find') {
    $words = array_values(array_filter(preg_split('/\s+/', mb_strtolower(trim((string) ($args[3] ?? ''))))));
    if (!$words || count($args) > 4) { fwrite(STDERR, "find \"<words>\": a name, phone, email or street\n"); exit(2); }
    $hay = fn(array $r) => mb_strtolower(implode(' ', array_map(fn($v) => is_scalar($v) ? (string) $v : '', [$r['name'] ?? '', $r['phone'] ?? '', $r['email'] ?? '', $r['town'] ?? '', $r['address'] ?? '', $r['addr'] ?? '', $r['id'] ?? ''])));
    $hit = fn(array $r) => !array_filter($words, fn($w) => !str_contains($hay($r), $w));
    $n = 0;
    [$ls] = jvsRun($name, 'leads', 'GET');
    foreach ((array) ($ls['leads'] ?? []) as $l) if (is_array($l) && $hit($l) && $n++ < 25)
        jvsSay('lead ' . ($l['id'] ?? '') . ' | ' . ($l['name'] ?? '') . ' | ' . ($l['status'] ?? '') . ' | ' . ($l['phone'] ?? '') . ' | ' . ($l['email'] ?? '') . ' | ' . ($l['town'] ?? '') . ' | owner ' . (($l['owner'] ?? '') ?: '-')
            . (isset($l['job']['id']) ? ' | job ' . $l['job']['id'] . ' on ' . ($l['job']['date'] ?? '') . ' (' . ($l['job']['crew'] ?? '') . ')' : ''));
    [$cs] = jvsRun($name, 'customers', 'GET');
    foreach ((array) ($cs['customers'] ?? []) as $c) if (is_array($c) && $hit($c) && $n++ < 40)
        jvsSay('customer ' . ($c['id'] ?? '') . ' | ' . ($c['name'] ?? '') . ' | ' . ($c['phone'] ?? '') . ' | ' . ($c['email'] ?? '') . ' | ' . ($c['address'] ?? '') . ' ' . ($c['town'] ?? '') . (($c['lead'] ?? '') !== '' ? ' | lead ' . $c['lead'] : ''));
    if (!$n) jvsSay('Nothing of ' . $name . '\'s matches "' . implode(' ', $words) . '".');
    exit(0);
}

$raw = (string) stream_get_contents(STDIN); $body = trim($raw) === '' ? [] : json_decode($raw, true);
if (!is_array($body)) { fwrite(STDERR, "the body is not JSON\n"); exit(2); }
if (in_array($act, JVS_READ, true)) {   /* a read: the body's plain values go as the query (from, to, date, id ...) */
    $get = []; foreach ($body as $k => $v) if (is_string($k) && preg_match('/^[a-z]{1,12}$/D', $k) && (is_string($v) || is_int($v))) $get[$k] = (string) $v;
    [$j, $txt] = jvsRun($name, $act, 'GET', $get);
    echo $j !== null ? json_encode($j, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) : $txt, "\n";
    exit($j !== null && !empty($j['ok']) ? 0 : 1);
}

/* a change: the never keys, then whose record it is */
foreach (JVS_NO_KEYS as $k => $why) if (!empty($body[$k])) jvsRefuse($why . ' stays with Matthew', $L + ['body' => $body]);
[$label, $kind] = JVS_WRITE[$act];
$lead = ''; $what = '';
switch ($kind) {
    case 'lead': $lead = (string) ($body['id'] ?? ''); break;
    case 'job': $lead = jvsLeadOf('jobs.log', (string) ($body['job'] ?? '')); $what = 'job ' . ($body['job'] ?? ''); if ($lead === '') jvsRefuse('no such job', $L + ['body' => $body]); break;
    case 'jobid': $lead = ($body['id'] ?? '') !== '' ? jvsLeadOf('jobs.log', (string) $body['id']) : (string) ($body['lead'] ?? ''); if (($body['id'] ?? '') !== '' && $lead === '') jvsRefuse('no such job', $L + ['body' => $body]); break;
    case 'walk': $lead = ($body['id'] ?? '') !== '' ? jvsLeadOf('deskwalks.log', (string) $body['id']) : (string) ($body['lead'] ?? ''); break;
    case 'customer':
        if (($body['id'] ?? '') !== '') {
            [$cs] = jvsRun($name, 'customers', 'GET'); $cu = null;
            foreach ((array) ($cs['customers'] ?? []) as $c) if (is_array($c) && ($c['id'] ?? '') === $body['id']) $cu = $c;
            if (!$cu) jvsRefuse('that customer is not in ' . $name . '\'s list', $L + ['body' => $body]);
            $lead = (string) ($cu['lead'] ?? ''); $what = 'customer ' . ($cu['name'] ?? '');
        } else $lead = (string) ($body['lead'] ?? '');
        break;
}
$theLead = null;
if ($lead !== '') {   /* Matthew's leads never show in their Pipeline, so one that is not there is never theirs to change */
    [$ls] = jvsRun($name, 'leads', 'GET');
    foreach ((array) ($ls['leads'] ?? []) as $l) if (is_array($l) && ($l['id'] ?? '') === $lead) $theLead = $l;
    if (!$theLead) jvsRefuse('that lead is not in ' . $name . '\'s Pipeline (it may be Matthew\'s)', $L + ['body' => $body]);
} elseif ($kind === 'lead') jvsRefuse('say which lead (its id, from find)', $L + ['body' => $body]);

if (!$yes) {
    jvsSay('PREVIEW, nothing changed yet. As ' . $name . ': ' . $label . '.');
    if ($theLead) jvsSay('Lead: ' . ($theLead['name'] ?? '') . ' (' . ($theLead['status'] ?? '') . ', ' . ($theLead['phone'] ?? '') . ', ' . ($theLead['town'] ?? '') . ')' . ($what !== '' ? '; ' . $what : ''));
    jvsSay('What would be sent: ' . json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    jvsSay('Tell ' . strtok($name, ' ') . ' exactly that, and run it again with --yes only after they say yes.');
    exit(0);
}
[$j, $txt, $who] = jvsRun($name, $act, 'POST', [], json_encode((object) $body));
$ok = is_array($j) && !empty($j['ok']);
jvsLog($L + ['label' => $label, 'body' => $body, 'ok' => $ok, 'error' => is_array($j) ? (string) ($j['error'] ?? '') : 'no answer', 'ran' => (string) ($who['me'] ?? ''), 'role' => (string) ($who['role'] ?? '')]);
if (!jvsWhoOk($who, $name)) { echo "STOPPED: it did not run as $name. Tell Matthew.\n"; exit(3); }
echo $j !== null ? json_encode($j, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) : trim($txt), "\n";
exit($ok ? 0 : 1);
