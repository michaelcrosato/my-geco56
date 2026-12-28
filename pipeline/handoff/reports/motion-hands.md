# What the builder of `motion-hands` reports

**Package 7, Hands: done.** Branch wt/motion-hands (72fb5b3), wt/all joined at 5637980; joins today's wt/all without conflict.

**Passed**
- Final commit: motion-hands 10, motion-yard 10, motion-face 24, level 28, stealth 10, story 8, docs 7.
- Up to a few commits earlier: body 15, limbs 12, scenes 8, seam 6, rules 11, hero 19, combat 25, words 21.

**Measured**
- **Doors:** 1.98, 3.60, 5.50 and 8.25 m/s stay exactly that. A palm is on the leaf for 23/13/9/5 pictures.
- **Hand on the thing, from 1.4 m:** flagship 100 %, crank 84 %. Knight crank 75 %, pump 92 %. Toy valve 73 %, lever 80 %.
- **Answer after the press:** guessed ≤ .32 s, told ≤ .72 s, gate 1.1 s.
- **Carried crates:** ≤ 3 cm into a leaf. Under a lintel they come down from over his head.
- **Badly timed uses** (over 1000; flat, slope, raft, corner): in the final rounds each begun use answered once, nobody stuck.
- **Phone:** under 120 draws at every station. **Cost:** no difference beyond noise.
- 16 stations; the double does them all.

**Engine faults mended**
- Fingers became NaN while chopping.
- The chest jerked when somebody working came to a stop.
- The free hand let go of what the other carried.
- Manor doors needed steel that was not packed.

**Different from the plan**
- The hand on a door is a job of the rules, not a habit.
- By the rules a sitter stands before his seat.
- push, pull, drag and burst exist only with flowing handling.
- No stations "slider" and "hands".
- Eight recorded runs written anew: pictures changed; rules only in `side`, where throws now keep to the line.

**Open**
- The crank peg is lost by up to 7 cm low in its circle.
- Hands reach 39 m/s in one picture when he turns about out of a skid (stage 1's).
- g.say still uses the old talking clip.
- Only the giver moves when something is handed over.
- Nobody has held a stick; my request for Mac photos is unanswered.

**For the next package**
- **Conflicts:** wt/motion, -air, -walls, -world clash in poser, runner, move, mostly also limbs and law; -habits in poser, move, stances; -camera only in motion-runs.json and strip.mjs.
  - law.ts: unite the FOLLOW lists.
  - double.ts: keep mine; it holds his line and waits for the raft (`ready`).
  - motion-runs.json: record anew.
- **Things offer themselves:** `skills.by.offers(move, thing, use)`. `b.work` is what hands work on, `b.load` what they carry; doors read `by.carries`.
- **Looks:** `as: [hit, seconds]` fits clips to other skeletons; `hips: 'seat'`; a stance over some parts lets the source under it lie there too.
- **New:** `far` on props, `weight = 0` for ghosts, `how: 'gate'`.
- **Others' files changed:** world/props.ts, world/level/doors.ts, kit/combat.ts, character.ts, creature.ts, tools/strip.mjs, bare.mjs, rules.mjs.
