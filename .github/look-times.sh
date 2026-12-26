#!/bin/bash
# How long the commands take that agents run most, old engine (in old/) against this one, on this machine and nothing beside it.
mkdir -p out; T() { local root=$1; shift; local t=$(date +%s.%N); (cd $root && timeout 1500 ./geco "$@" > /tmp/said.txt 2>&1); local code=$?; printf '%-5s %-28s %6.1f s   ends with %s   %s\n' "$([ $root = old ] && echo old || echo new)" "$*" "$(echo "$(date +%s.%N) - $t" | bc)" "$code" "$(tail -1 /tmp/said.txt | cut -c1-110)" | tee -a out/times.txt; cp /tmp/said.txt "out/$([ $root = old ] && echo old || echo new)-$(echo "$*" | tr -c 'a-z0-9\n' '-').txt"; }
for root in old .; do T $root build starter; T $root shot starter; T $root check starter; T $root check starter; T $root check arena; T $root check kart; T $root play starter --auto; done
