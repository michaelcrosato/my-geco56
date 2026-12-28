#!/bin/bash
# wt.sh <name> [from]: a worktree of its own beside the repository, on branch wt/<name>, that shares the libraries and voices ./setup has fetched
set -e; repo=$(cd "$(dirname "$0")/../../.." && pwd); WT=${WT:-$(dirname "$repo")/wt}; n=$1; from=${2:-HEAD}; cd "$repo"; mkdir -p "$WT"; [ -d "$WT/$n" ] || git worktree add -q -b "wt/$n" "$WT/$n" "$from"
cd "$WT/$n"; ignore="$(git rev-parse --git-common-dir)/info/exclude"; mkdir -p "$(dirname "$ignore")"; for d in node_modules .tools; do [ -e $d ] || ln -s "$repo/$d" $d; grep -qx "$d" "$ignore" 2>/dev/null || echo $d >> "$ignore" # links to them are not to be committed
done; mkdir -p .cache; cp -n "$repo"/.cache/browser4*.json .cache/ 2>/dev/null || true; echo "$n $(git rev-parse --short HEAD) $(git status --porcelain | wc -l) changes"
