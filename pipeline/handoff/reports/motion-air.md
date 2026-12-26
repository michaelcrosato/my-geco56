# What the builder of `motion-air` reports

Package 5, "Air", is finished on wt/motion-air (f4d45d1). It contains wt/motion up to c21a656 and wt/all up to 5637980.

**Done**
- Rows 9 to 14, plus `roll_on` (a dive with the stick held rolls onto his feet) and `push_up` (he gets up from his belly). Each has sound, dust or air.
- Eight stations: three, long, hoop, flips, spin, pound, heads, hedges. `y.notes()` hangs a scale along the good path.
- The lap has the long jump, the paper hoop, and lip, double, triple.

**Measured**
- Jump, dive, belly, roll by stick alone: 8.54 m/s. No chain exceeds 1.15 sprint.
- Somersaults end within 5° of upright: level, slope, roof, step.
- Hands and feet stay under 11 m/s in 95 of 100 pictures (pound 17, worst 31); held feet slip 0 cm. Checked on woman, knight, toy, goblin.
- Lap 24.5 s, back 22.5 s, never still; five bodies ran it.
- Controller and two thumbs reach every trick. Ten random minutes: nothing unasked.
- Rules cost 1–3 µs more a step; a phone draws 12 more.
- Motion tests are green. Crisp is bit-equal. Five recorded runs re-recorded (hero, skills, rare, side, seats), picture only.

**Deviations**
- Speed cap 1.15, not 1.2; section 12 demands it. In flow the slide's push obeys it too.
- Dives have a round top; without it the chain made 8.11.
- Flights are poses by hand, not clips; `instead` keeps a game's own clip.
- A whirl is 0.9 turn in the hand; camera swings do not count.
- An early jump waits 0.18 s, not 0.13. Chain leaps also count 0.1 s after an edge.
- `skills: true` brings tricks only where he flows.
- From high up a dive rolls instead of landing on the belly.
- Two hedges, not three.

**Open**
- I measured the sounds but nobody has heard them. Real-card pictures are requested in mac/ask.txt; none had come.
- A somersault that meets a wall puts his feet through it for about 0.1 s.
- A free camera (`t.view`) makes him crisp, so his tricks vanish.
- fx.test 13 (after-images) fails, as it did on 23662a6.
- hero.test 12–19 ran only in Node, where 12 and 19 cannot work.
- I did not run `npm run gen`; the moves have no docs page.

**The next package must know**
- [roll] at a sprint is now a dive. Jumps within 0.2 s of landing chain, so shows that want plain jumps must pause 0.25 s; I changed two in lawn.ts.
- `look.turn` takes `from`, `by`, `even`; `tilt(c, o, u)` gets the share of the flight. `airs.ts` has `sound`, `push`, `gust`, `every`.
- Expect conflicts with motion-walls, -world and -hands in body, law, limbs, move, poser, runner, springs, stances, go and lap.
- Also edited outside my files: controller, skills, lively, wishes, low, climb, fx presets (`push`, `spin`), audio recipes, yard and signs.
