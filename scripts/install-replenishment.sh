#!/bin/bash
# Install from a checkout with .env. Re-run after updating the importer or blocked SKUs.
set -euo pipefail
cd "$(dirname "$0")/.."
dest="$HOME/Library/Application Support/AmazonReplenishment"
label=com.christianvidalwolf.replenishment
plist="$HOME/Library/LaunchAgents/$label.plist"
main="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)"
test -f "$main/.env"
mkdir -p "$dest" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
chmod 700 "$dest"
cp scripts/replenishment.mjs blocked_skus.txt "$dest/"
ln -sfn "$main/.env" "$dest/.env"
python3 - "$plist" "$label" "$(command -v node)" "$dest" <<'PY'
import os,plistlib,sys
_,path,label,node,dest=sys.argv
log=os.path.expanduser("~/Library/Logs/replenishment.log")
with open(path,"wb") as f:
    plistlib.dump(dict(Label=label,ProgramArguments=[node,dest+"/replenishment.mjs",dest,"--publish"],
        RunAtLoad=True,StartInterval=3600,StandardOutPath=log,StandardErrorPath=log),f)
PY
launchctl bootout "gui/$UID/$label" 2>/dev/null || true
launchctl bootstrap "gui/$UID" "$plist"
