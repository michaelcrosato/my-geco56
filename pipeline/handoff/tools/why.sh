#!/bin/bash
# why.sh <run> <job name>: the failures of one job, in full
S=${S:-/tmp/geco}; mkdir -p $S/ci; J=$(gh api "repos/michaelcrosato/my-geco56/actions/runs/$1/jobs?per_page=100" --jq ".jobs[] | select(.name==\"$2\") | .id"); f=$S/ci/log-$1-$(echo $2 | tr -dc 'a-z0-9').txt; gh api "repos/michaelcrosato/my-geco56/actions/jobs/$J/logs" > $f 2>/dev/null; echo "$f"
grep -a "FAIL \|passed in" $f | cut -c30-200
if grep -a -q "failing tests:" $f; then n=$(grep -a -n "failing tests:" $f | head -1 | cut -d: -f1); sed -n "$n,$((n+45))p" $f | cut -c30-700; else for n in $(grep -a -n "[^#]*not ok" $f | cut -d: -f1 | head -4); do sed -n "$n,$((n+20))p" $f | cut -c30-700; echo ...; done; fi
