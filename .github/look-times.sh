#!/bin/bash
# How long the commands take that agents run most, old engine (in old/) against this one, on this machine and nothing beside it: seconds by the clock, and of all processors together. look-times.sh pages: only this one, with a line for every page.
mkdir -p out; TIMEFORMAT='%R %U %S'
T() { local root=$1 n=$([ $1 = old ] && echo old || echo new); shift; local f="out/$n-$(echo "$*" | tr -c 'a-z0-9\n' '-').txt" t; t=$( { time (cd $root && ./geco "$@" > /tmp/said.txt 2>&1); } 2>&1 | tail -1 ); cp /tmp/said.txt "$f"; printf '%-5s %-28s %6.1f s by the clock %7.1f s of work   %s\n' "$n" "$*" "$(echo $t | cut -d' ' -f1)" "$(echo $t | awk '{print $2 + $3}')" "$(grep -v '^SPY\|page \|browser starts' /tmp/said.txt | tail -1 | cut -c1-110)" | tee -a out/times.txt; }
if [ "$1" = pages ]; then export GECO_SPENT=1 NODE_OPTIONS="--import $PWD/.github/look-spy.mjs"; for x in starter arena kart; do T . check $x; sed -n '/^SPY/,$p' out/new-check-$x.txt; done; exit 0; fi
for root in old .; do T $root build starter; T $root shot starter; T $root check starter; T $root check starter; T $root check arena; T $root check kart; T $root play starter --auto; done
