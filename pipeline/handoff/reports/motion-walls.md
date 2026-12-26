# What the builder of `motion-walls` reports

**Package 6, "Walls": done.** Worktree /home/user/wt/motion-walls, branch wt/motion-walls, commit 1a3845d. wt/all (6d9be20) is merged in, conflicts solved.

**Done**
- All moves of rows 15–25; `g.pole`, `g.bars`, `g.bar`, `climb: true`; 16 stations; long house with the lap over its roof (about 26 s out, 22 s back).

**Proven**
- All passed at the end: walls 8, scenes 10, body 15, limbs 12, rules 11 (crisp step for step). Passed on the merge, before two small last edits: seam 6, hook and rest 17, docs 47.
- yard 10 and hero 19 pass, partly in Node, partly in a browser; pad and two thumbs run the lap.
- Hands lie within 1.5 cm in over 90 % of pictures on woman, knight, goblin and toy (cliff: over 85 %).
- Every new move has a scene: under 25 m/s, 2300 m/s².
- Random presses, 300 s for each of four seeds: nobody stuck or in a wall.
- In holds rules cost less than running, looks up to 1.2 times as much.

**Deviations**
- Stances and limbs replace climb_pipe, climb_wall and wall_run: no extra downloads.
- Edges under about .77 of his height above his feet are scrambled, not hung on (plan .55); hanging would drop him a metre.
- hop_down needs a slow stick, or nothing ahead to jump to. Bars stand every .45 m; two steps reach 3.9 m.
- Vault, wall run, climb, swing, scramble and lower are off in side views and crisp. Holds look new there too, so I recorded seven looks anew; rules and faces are equal to the bit.
- Existing tests changed: higher edges in scenes and body, the lap filmed for 21.4 s, "still" in the pad lap measured in 3D.
- Edits outside my files: limbs, poser, springs, stances, runner, body, people, around, move, law, character (`weight: 0` is a ghost), hero, skills, physics, heroes.md, bare, strip, lap, double, keys, bodies. I ran gen.

**Open**
- Not seen on a real card; ten stations drawn here in low quality look right.
- Turning about under bars, a hand is up to 16 cm off for about ten pictures (knight).
- In free flight a hand or knee can go a few cm into a wall before a kick.
- By crisp rules one hand reaches into the air at a ladder's top.
- Not mine: land_roll's hands reach 28 m/s; a pound falls a metre a step.

**For the next package**
- holding.ts: `rides`, `goAlong`, `takes`; `means`/`meant` keep a held stick's meaning over an edge. climb.ts: `takesHere`/`comes` let him take hold as fast as he is.
- Set `b.due` and `b.brim` in `begin`, else one picture lacks the landing.
- `Posture.lean` and `look.about` turn him with a rope or bar. A hard blow while holding becomes let_go until stagger exists.
- A foot drawn to a named place turns its knee from hanging straight down; keep that when merging `bend()`.
- After joining the lanes: `npm run gen`, then `RECORD=all`.
