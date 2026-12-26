# What the builder of `motion-world` reports

**Package 8 is done**: branch wt/motion-world, 4705660, clean, from wt/all 23662a6. It contains your cherry-pick 2c0d8bb.

**Built**
- Rows 26, 27 and 37–44, plus hands and knees; faces react (`look.face`).
- 16 stations in `world.ts`. Hill, lip and raft still run.

**Proven**
- In Node: motion-world 7, scenes 11, rules 11 (crisp to the bit), seam 6, limbs 12, body 15.
- motion-yard: 9 of 10 in the browser, including the lap by pad and thumbs. The tenth (the flap lay in the target's way) is mended and passes in Node only.
- False starts: ten minutes of random players, none unasked. Monkey: ten players, a minute each, none lost, stuck or in a wall.
- Flagship: hands and feet mostly ≤ 25 m/s; blows and a bumped head 28, fire and steep hill 32. Knight, goblin and toy pass five scenes.
- Cost on the loaded machine: rules 59 → 66 µs, look unchanged. Yard: at most 115 draws on low quality.

**Old faults mended**
- Whoever leapt out of water once sank ever after.
- Hands shot off at 36 m/s when his heading leapt.
- Feet went into the ground at the foot of a hill.
- Slides on slopes began with a leap.

**Deviations**
- Stumble: only on things tagged `trips`, or landings L .8–1.
- Sidle: ledges ≤ .5 m. Hill slide: only going down.
- No jolt on untagged kerbs.
- Kerb stands on the lawn, bonk at [21.6, 3.3] in the wallrun place.
- `law.ts`: two names and `HELP.slot`.
- `hurt` takes `weight` (core/entity.ts).
- Shared motion files changed: poser, limbs, springs, stances, runner, body, people, around, drive, move, cue, gaits; also controller.ts, `lawn.ts` (one show) and the double, which now flows.

**Open**
- `motion-face`: 14 recorded runs show another picture; rules are unchanged. Two already differed before this package, in Node. My recording stopped for lack of memory: after merging, run `RECORD=all node --test tests/motion-face.test.mjs`.
- Whole docs suite not finished (8 passed).
- Seen in software pictures only: no Mac pictures yet, and nobody has held a stick.
- Toys tread water with stiff arms.
- For walls: hanging on a ledge lower than his reach puts his feet under the floor.

**The next package must know**
- `hurt(0, { weight, push, lift })`: above .45 he staggers, above .85 he falls. Tag `hot` makes him hop.
- Wind and currents: add to `mover.blown` every step.
- Move records also take `stride`, `treads` and `look.face`. Moves outside `LAW` work without `starts`.
- Poses for `part: 'upper'` never call `body()`.
- The yard has about five draws left on phones: join meshes, or use `small()` in `world.ts`.
- `npm run gen` was run; run it again after merging.
