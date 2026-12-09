#!/bin/bash
# Save The Surge Team's Facebook Page key into the post calendar (4 Dec 2026).
#   bash traverse/ops/surge-page-token-save.sh
# Asks for the key with hidden typing, checks with Meta which Page it is (must be "The Surge Team"), then on the server: backs up
# state.json, saves the key to post-calendar-surge-data/private/client-surge.json (Surge's own post calendar since 9 Dec 2026) (0600) and points the Surge client at that Page ("own" token).
# The Surge hold stays on. The key is never printed or written on this machine.
set -u
read -r -s -p "Paste The Surge Team Page key, then Enter: " TOK; echo
TOK="$(printf '%s' "$TOK" | tr -d '[:space:]')"
[ -n "$TOK" ] || { echo "Nothing pasted."; exit 1; }
# 4 Dec: a user token works too: the Page key for The Surge Team is taken from its me/accounts (never printed)
TOK=$(printf '%s' "$TOK" | php -r '
$t=trim(stream_get_contents(STDIN)); $cx=stream_context_create(["http"=>["ignore_errors"=>true]]);
$a=json_decode(@file_get_contents("https://graph.facebook.com/v21.0/me/accounts?fields=name,access_token&limit=100&access_token=".urlencode($t),false,$cx),true);
foreach(($a["data"]??[]) as $p) if(strcasecmp(trim($p["name"]),"The Surge Team")===0 && !empty($p["access_token"])){ fwrite(STDERR,"That was your user token; took The Surge Team Page key from it.\n"); echo $p["access_token"]; exit; }
if(isset($a["data"])) fwrite(STDERR,"User token: Pages it reaches: ".(implode(", ",array_map(fn($p)=>$p["name"],$a["data"]))?:"none")."\n");
echo $t;')
INFO=$(printf '%s' "$TOK" | php -r '
$t=trim(stream_get_contents(STDIN));
$r=json_decode(@file_get_contents("https://graph.facebook.com/v21.0/me?fields=id,name,instagram_business_account{id,username}&access_token=".urlencode($t),false,stream_context_create(["http"=>["ignore_errors"=>true]])),true);
if(isset($r["error"])){echo "ERR ",$r["error"]["message"];exit;}
echo $r["id"],"|",$r["name"],"|",$r["instagram_business_account"]["username"]??"";')
case "$INFO" in ERR*) echo "Meta refused that key: ${INFO#ERR }"; exit 1;; esac
NAME=$(echo "$INFO" | cut -d"|" -f2 | sed "s/^[[:space:]]*//;s/[[:space:]]*$//"); echo "Meta says this key is for the Page: $NAME (Instagram: $(echo "$INFO" | cut -d'|' -f3))"
[ "$NAME" = "The Surge Team" ] || { echo "That is not The Surge Team, so nothing was saved."; exit 1; }
PHP=$(cat <<'EOF'
<?php
define('PC', 1); require __DIR__ . '/lib.php';
$tok = trim(stream_get_contents(STDIN));
$m = pcGraph('GET', 'me', ['fields' => 'id,name,instagram_business_account{id,username}', 'access_token' => $tok]);
if ($e = pcErr($m)) exit("server check failed: $e\n");
$ig = $m['instagram_business_account'] ?? null;
$r = pcMutate(function (array &$S) use ($m, $ig, $tok) {
    if (!isset($S['clients']['surge'])) return 'no surge client';
    foreach ($S['clients'] as $o) if ($o['id'] !== 'surge' && empty($o['archived']) && $o['page_id'] === (string) $m['id']) return 'page already assigned to ' . $o['name'];
    if (!pcSaveClientToken('surge', $tok)) return 'token save failed';
    $S['clients']['surge'] = array_merge($S['clients']['surge'], ['conn' => 'own', 'page_id' => (string) $m['id'], 'page_name' => trim((string) $m['name']), 'ig_id' => (string) ($ig['id'] ?? ''), 'ig_user' => (string) ($ig['username'] ?? '')]);
    foreach ($S['posts'] as &$p) if ($p['client'] === 'surge' && $p['status'] === 'approved') { $p['status'] = 'draft'; $p['approval'] = null; pcLog($p, 'server', 'Approval dropped: Surge moved to The Surge Team Page'); }
    unset($p);
    pcEvent(['t' => 'client', 'id' => 'surge', 'by' => 'Matthew (terminal)', 'what' => 'connected to ' . $m['name'] . ' with its own Page token']);
    return 'saved';
});
echo "result: $r\n";
EOF
)
SG="bash $HOME/jarvis/bin/sg.sh trav"
printf '%s' "$PHP" | $SG 'cat > ~/www/traverseplatforms.com/post-calendar-tools/_surge-tok.php' || { echo "Could not reach the server."; exit 1; }
$SG 'cd ~/www/traverseplatforms.com && mkdir -p ~/upload-backups && cp -p post-calendar-surge-data/state.json ~/upload-backups/pc-state.before-surge-page-$(date +%Y%m%d-%H%M%S).json' < /dev/null
printf '%s' "$TOK" | $SG 'cd ~/www/traverseplatforms.com/post-calendar-tools && PC_INSTANCE=surge php _surge-tok.php; rm -f _surge-tok.php; PC_INSTANCE=surge php runner.php check 2>&1 | grep -i "surge"'
unset TOK
echo "Done. Surge posting is still on hold."
