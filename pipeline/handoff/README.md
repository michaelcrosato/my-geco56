# Handoff, 26 December 2026

The last session stopped because its allowance ran out, not because the work was done. This folder holds what it had in its hands. Delete it when nothing in it is needed any more.

## Where things stand on 28 December
Work goes on from this page on, on the branch `claude/stoic-galileo-xt6nmq`; `main` holds the last commit that passed everything. Five critics have played the Playground anew (nothing of the old list is left as it was), and what they found is being mended area by area: ground, air, holds and hands, world, then the yard itself. Houses with an outside, cities that live and water that carries are being built. Mended on the way:
- **The land had cracks at whole metres**, where games put their heroes: whoever stood there fell for good.
- Leaves open only on the line of sight, the tree still stands. Rain can be seen by day. A floor buried under the land is named. `e.pos = [x, z]` works. `t.film()` shows how somebody moves.
- The tower defence test that failed now and then: the first tap in a fresh browser took half a second on the clock and counted as a long press. In held time the game's clock counts now (0 of 42 fresh browsers, 5 before).
- The levels of `towers` get harder one after the other. `net piggy` and the test of the looping track pass here again and again; the square flecks in puddles cannot be seen on a real card.

## Where things stood on 26 December
- **Finished, on this branch and in `main`**: the engine's own renderer on WebGPU with WebGL2 as the way out; TV support removed; challenges, sessions for 52in1, words in many languages, sliders, clips, controllers; missions, abilities, arenas, races without a road, stealth, actors and recordings, rest places, shells and grappling hooks, sieges; the new motion system with all its moves: running, stairs, jumps in chains, flips, dives, walls, ledges, ladders, ropes, bars, rails, doors, levers, carrying, sitting, work, blows, falls, ice, wind, water, and what he does by himself; the camera from behind and `controls: ['hero']`; the Playground with 66 stations and its lap. How it is all put together: [../notes/CONTRACT.md](../notes/CONTRACT.md).
- **Unfinished**: two lanes that had only begun, each a branch of its own, packed into `lanes.bundle`; and what the plans below say.
- **Tests**: GitHub runs all of them for every push: 12 jobs without a graphics card, 4 on a Mac with one, 1 in Firefox. The newest state that passed everything is named in the last section, and is what `main` holds.

## The flagship character: joined, now it wants an eye
All six lanes of moves are joined. What each builder left open, and what the next one has to know, is in [reports/](reports/): `motion.md`, `motion-air.md`, `motion-walls.md`, `motion-hands.md`, `motion-world.md`, `motion-habits.md`, `motion-camera.md`. What the join itself left:
- **Quick holds**: the list `OPEN` in `tests/motion-scenes.test.mjs` names nine scenes that go a little over their limits for a picture or two (a foot onto a rail at 30 m/s, a vault at 26, where 25 is allowed). They have to be smoothed and taken out of the list, one by one.
- **The camera** comes closer than 2 m at seven stations (ledges, lower, chest, drawers, startle, lift, bank).
- **A phone** draws up to 147 things in the busiest corner of the yard (between `work` and `handles`); it was meant to be 120.
- **The look of the hero who is played** costs 45 millionths of a second a picture, 27 before the join; that of all others is as it was (`what a frame costs` in `tests/motion-body.test.mjs`).
- **Nobody has held a stick**: all of it was played by scripts, also through emulated controllers and thumbs. [look-at.md](look-at.md) says what to look at on a real card.

After a change of the look: `RECORD=all node --test tests/motion-face.test.mjs`; `face` and `way` must stay as they were unless a rule was meant to change. Strips: `node tools/strip.mjs --yard <station>`.

## Take up a lane
```bash
git fetch --unshallow origin 2>/dev/null; git fetch pipeline/handoff/lanes.bundle 'refs/handoff/*:refs/heads/handoff/*'
```
```bash
git worktree add ../w-houses handoff/w-houses
```
| Lane | What it is | State |
|---|---|---|
| `w-houses` | houses with an outside: roofs, fronts, windows that glow ([picture of what is wrong](plans/house-from-outside.jpg)) | begun: `engine/world/level/outside/` |
| `k-city` | cities that live: traffic that gives way, walkers, police | only begun: `engine/kit/traffic/` |

`k-city` joins without a clash; `w-houses` clashes in `engine/generated/`, which `npm run gen` makes anew, and in a few lines of `engine/render/lights.ts`, `engine/world/level/level.ts` and `mesh.ts`, which became faster on 28 December.

## What is left, in this order
| | Plan | Brief |
|---|---|---|
| 1 | **The flagship character feels right.** Critics play him, menders smooth what they find; then the lap, his docs, other bodies, sets of moves one can swap in: [plans/motion.md](plans/motion.md), [plans/motion-critic.md](plans/motion-critic.md) | `flows/motion-feel.js` (`motion-stage-2-now.js` is how the moves were briefed) |
| 2 | **The two lanes that had begun**: houses with an outside, cities that live | `flows/wide-houses.js`; `flows/kits-two.js`, its last part |
| 3 | **The wide world**: water that carries, worlds of eight kilometres with maps, regions that burn and grow back; mirrors, portals, light of hand-built rooms; cameras; levels: [plans/wide.md](plans/wide.md) | `flows/wide-water.js`, `wide-views.js`, `wide-cameras.js`, `wide-levels.js`, then `wide-fresh.js`, which looks at all of it with fresh eyes |
| 4 | **Kits for kinds of games without one**: endless runners, farms and life, belt brawlers: [plans/kits-three.md](plans/kits-three.md), rules for all kits in [plans/kits.md](plans/kits.md) | `flows/kit-run.js`, `kit-garden.js`, `kit-street.js` |
| 5 | **Bodies from code**, `g.body`, on the skeleton of the flagship | `flows/flesh.js` |
| 6 | **Doubters** prove and mend what tests do not ask; then the small faults below, names nobody uses, README and notes | `flows/sceptics-two.js` |

What the renderer was built by: [plans/native.md](plans/native.md).

The files in `flows/` are scripts for the Workflow tool of Claude Code; without it each is a good brief for single agents. They ask where things are on your machine: `args: { repo: '…/my-geco56', notes: '…' }`. `notes` is the folder with the owner's private notes, unpacked (it holds `OPPORTUNITIES.md`; nothing of it may get into this public repository). Pictures and trials go to `/tmp/geco` and worktrees to `wt` beside the repository, unless `pictures` and `trees` say otherwise; `wide-fresh.js` takes `news` as well, what was built. They were written one after the other during one day: what they call news is built by now, and where they and reality disagree, reality wins. Before the first one:
```bash
./setup && mkdir -p /tmp/geco && pipeline/handoff/flows/wt.sh all
```
`tools/` holds small helpers; their first lines say how they are called. `why.sh <run> "<job>"`: why a job on GitHub failed. `verify.sh <commit> <tests…>`: proves a commit in a worktree of its own and records the runs anew. `clash.py <files…>`: what each side of a merge really changed, word by word, and `solve.py` to put both together. `compare.mjs`: old engine against new. `late.mjs`: shaders that come too late. `say.mjs`, `blindlive.mjs`: what goes wrong in an example. `cost.mjs`: what a picture costs. `sheet.py`: many pictures on one sheet.

## Worth knowing
- **What your machine can do**, how many agents may test on it at once, and how to see and measure things on a real card: [machine.md](machine.md). The briefs send every agent there.
- **What to look at on a real card**: [look-at.md](look-at.md).
- **Small faults nobody has mended yet**: puddles in the rain show small square flecks in what they mirror; `audio.test` "a recorded track runs across its loop" failed twice on a busy machine in the lane `motion-habits`; a list made on the card before the card was lost and first drawn afterwards is refused; in split screen two rooms with different air share that of the first player inside; names nobody uses are still in `engine/` (`noUnusedLocals` finds about 80); `./geco net piggy` ended badly on a busy machine and wants a look on a quiet one; level one of `examples/towers` is too easy for a careful player.
- Nobody has tried a real phone, Safari, a real controller, or listened to the sound: see [../notes/NEXT.md](../notes/NEXT.md).

## The last commits
- `a9d25f0`: games open in about half the time and run more evenly; `main`, green in all 17 jobs and on a computer with a graphics card.
- `da5b930`: **green in all 17 jobs, and merged into `main`**. Fresh clones on GitHub: 12 without a graphics card, 4 on a Mac with one, 1 in Firefox. It has everything named as finished above, with all moves of the character joined.
- What `main` and this branch have beyond it touches only this folder.
- **One test failed now and then, only with a real card**: `tests/challenge.test.mjs`, "towers: each of its challenges". Its first tap on a building plot, one second after the start, did not open the ring of towers in two runs of six. `da5b930` may have mended it (a tap on a thing now waits until the view stands still) and passed; if it fails again, its message says where the tap went and where the plot is.
- Commits with `[skip ci]` change nothing that is tested, or were steps on the way.
