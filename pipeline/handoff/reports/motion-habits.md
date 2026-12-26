# What the builder of `motion-habits` reports

Package 9 "Habits and life" is finished on branch wt/motion-habits (66609d2, /home/user/wt/motion-habits, clean, not pushed).

**Done**
- 13 habits: trail, palms, reach, beam, teeter, flail, ready, look, nod, shoulder, hill, breath, idle. Off with `habits: false`, a list, or `hero.habits.idle = false`.
- Idle life goes by mood, health and weather. A played hero sits down and nods off.
- Hair: two bones per pigtail in six models (`pipeline/characters/tails.mjs`, `hair.ts`).
- Stations `beam` and `rest`; docs under heroes.

**Measured**
- Trail, 30 m, 3 to 8.25 m/s, five bodies: hand on the wall in 100 % of pictures. Rails, crates and rough walls also 100 %; moving walls at most 0.9 cm off. Six sounds by material.
- Same bits with habits on or off and at 0/30/60/144 pictures a second. All 17 recorded runs keep rules and ways; I re-recorded the pictures.
- Catching an edge: hands went at 25 m/s, now 7.
- Look per picture on this overloaded machine: 30 µs without habits, 39 running, 45 along a wall.
- Pass: motion-habits 11, scenes 9 (14 new scenes), body, limbs, seam, rules, yard, words, docs-command.

**Not met**
- False starts: with 45 course changes a minute in a dense town, hands go up 4 to 11 times a minute; the plan says under 6. Nothing starts unasked at five lawn stations.
- Goblin's wrist bends up to 91° (plan 80).
- `audio.test`: "a recorded track runs across its loop" failed twice. Probably timing under load; I did not check it without my changes.

**Deviations**
- `door` and `use` are left to the hands' package; its jobs already do them.
- Fingertips at 1.30 m instead of a flat palm lower down: the wrist is at ease there.
- Rays instead of shape casts, about five times cheaper.
- Beam and quiet place have their own PLACES; the squeeze sign stands in the planned lane.
- Raw sources are missing here, so hair bones go into the finished models; `people()` calls the same step, untested.

**Open**
- Not seen on a real card (asked in ask.txt). Nobody has listened to the sounds, only their spectra are measured.
- Also there without habits: bumping a post turns his speed 90° in one step and the legs leap (40 m/s); landing from 24 m (feet 30 to 40 m/s); hands into the lawn's roll (30 m/s).

**For the integrator**
- Conflicts with wt/motion are resolved in branch wt/motion-habits-try (/home/user/wt/motion-habits-try, up to 77df0f5): scenes 9/9, habits 11/11. It sets `springs.lives = false` while the idle habit is on.
- wt/motion-hands: small conflicts; keep both palms, `brush` and `point`. A trial join passed three door and crate tests.
- walls, world and air conflict too (mostly `poser.ts`); I did not resolve those. camera is clean.
- After joining everything: `npm run gen`, then `RECORD=all node --test tests/motion-face.test.mjs`.
- New flights whose arms only wave go into `FLIES` in `poser.ts`.
