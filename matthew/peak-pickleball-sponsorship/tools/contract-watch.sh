#!/bin/bash
# Peak sponsor agreements: J.A.R.V.I.S. tells Matthew when a sponsor signs online, and again when Peak countersigns
# (Matthew, 4 Dec 2026: "Can you just have jarvis notify me?"). Runs every 10 minutes on the cloud machine (peak-contract-watch.timer).
# Reads the desk's contracts on the server (read only), compares with what it already told him, and sends one J.A.R.V.I.S. alert per change.
# Never sends anything to a sponsor; never changes the desk.
set -u
exec < /dev/null
ST="$HOME/.local/state/peak-contract-watch.json"; mkdir -p "$(dirname "$ST")"
NOW=$(bash "$HOME/jarvis/bin/sg.sh" trav 'php -r '"'"'$A=json_decode(file_get_contents(getenv("HOME")."/www/traverseplatforms.com/peak-desk-data/deals/contracts.json"),true); $o=[]; foreach(($A["c"]??[]) as $c){ $s=(string)($c["state"]??"sent"); if(!in_array($s,["countersign","signed"],true)) continue; $o[$c["cid"]]=["state"=>$s,"company"=>(string)$c["company"],"typed"=>(string)($c["signed"]["typed"]??""),"by"=>(string)($c["by"]??"")]; } echo json_encode($o);'"'"'' 2>/dev/null)
if ! printf '%s' "$NOW" | python3 -c 'import json,sys; json.load(sys.stdin)' 2>/dev/null; then echo "contract-watch: could not read the desk"; exit 1; fi
SEED=0; [ -f "$ST" ] || SEED=1
MSGS=$(python3 - "$ST" "$SEED" "$NOW" <<'EOF'
import json, sys
st_path, seed, now = sys.argv[1], sys.argv[2] == '1', json.loads(sys.argv[3])
try: old = json.load(open(st_path))
except Exception: old = {}
out = []
for cid, c in now.items():
    was = old.get(cid, {}).get('state')
    if was == c['state'] or seed: continue
    who = c['typed'] or 'They'
    if c['state'] == 'countersign' and was is None:
        out.append(f"{c['company']} signed their Peak sponsorship agreement online ({who}). It's waiting on Tyler to countersign; the countersign link went to his email.")
    elif c['state'] == 'signed':
        out.append(f"{c['company']}'s Peak sponsorship agreement is final: " + ("Tyler countersigned. " if was == 'countersign' else f"signed by {who}. ") + "They've been emailed their signed copy. Next: invoice whatever is still due on step 4 of Close this sponsor.")
json.dump({k: {'state': v['state']} for k, v in now.items()} | {k: v for k, v in old.items() if k not in now}, open(st_path, 'w'))
print('\n'.join(out))
EOF
)
[ -z "$MSGS" ] && exit 0
while IFS= read -r m; do
  [ -n "$m" ] && JARVIS_CLOUD=1 bash /home/yard/main/assistant/jarvis/tools/jarvis-status.sh alert "$m" && echo "told Matthew: $m"
done <<< "$MSGS"
