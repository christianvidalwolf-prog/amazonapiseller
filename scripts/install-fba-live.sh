#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
dest="$HOME/Library/Application Support/AmazonReplenishment"
label=com.christianvidalwolf.fba-live
plist="$HOME/Library/LaunchAgents/$label.plist"
main="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)"
test -f "$main/.env"
mkdir -p "$dest" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
chmod 700 "$dest"
compiler=backend/node_modules/.bin/esbuild
if [ ! -x "$compiler" ]; then compiler="$main/$compiler"; fi
"$compiler" scripts/live-stock.ts --bundle --platform=node --target=node22 --outfile="$dest/fba-live.cjs"
python3 - "$plist" "$label" "$(command -v node)" "$dest" "$main" <<'PY'
import os,plistlib,sys
_,path,label,node,dest,main=sys.argv
log=os.path.expanduser("~/Library/Logs/fba-live.log")
with open(path,"wb") as f:
    plistlib.dump(dict(Label=label,ProgramArguments=[node,"--env-file="+main+"/.env",dest+"/fba-live.cjs","--publish"],
        RunAtLoad=True,StartInterval=900,StandardOutPath=log,StandardErrorPath=log),f)
PY
launchctl bootout "gui/$UID/$label" 2>/dev/null || true
launchctl bootstrap "gui/$UID" "$plist"
