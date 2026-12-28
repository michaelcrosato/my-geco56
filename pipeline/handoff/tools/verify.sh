#!/bin/bash
# verify.sh <commit> <tests…>: checks a commit out in a worktree that nobody works in, records the runs anew there, and runs these tests side by side
S=${S:-/tmp/geco}; W=${W:-$(dirname "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")")/wt/proof}  # a worktree that nobody works in: flows/wt.sh proof
 O=$S/join/$(git -C $W rev-parse --short $1); mkdir -p $O; cd $W && git checkout -q --force --detach $1 && shift || exit 1
export GECO_ROOM=off; (RECORD=all timeout 500 node --test tests/motion-face.test.mjs > $O/face.txt 2>&1; cp tests/motion-runs.json $O/motion-runs.json) &
printf '%s\n' "$@" | xargs -P 3 -I{} sh -c "timeout 500 node --test tests/{}.test.mjs > $O/{}.txt 2>&1"
wait; for f in face "$@"; do echo "$f: $(grep -E '^# (pass|fail)' $O/$f.txt | tr '\n' ' ')"; grep -E "^not ok|error:" $O/$f.txt | cut -c1-260; done; echo "runs: $O/motion-runs.json"
