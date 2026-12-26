#!/bin/bash
# wt.sh <name> [from]: a worktree of its own beside the repository, on branch wt/<name>, that shares the libraries and voices ./setup has fetched
set -e; repo=$(cd "$(dirname "$0")/../../.." && pwd); WT=${WT:-$(dirname "$repo")/wt}; n=$1; from=${2:-HEAD}; cd "$repo"; mkdir -p "$WT"; [ -d "$WT/$n" ] || git worktree add -q -b "wt/$n" "$WT/$n" "$from"
cd "$WT/$n"; for d in node_modules .tools; do [ -e $d ] || ln -s "$repo/$d" $d; done; mkdir -p .cache; cp -n "$repo/.cache/browser.json" .cache/ 2>/dev/null || true; echo "$n $(git rev-parse --short HEAD) $(git status --porcelain | wc -l) changes"
