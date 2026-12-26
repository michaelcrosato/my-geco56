# Handoff, 26 December 2026

The last session stopped because its allowance ran out, not because the work was done. This folder holds what it had in its hands. Delete it when nothing in it is needed any more.

## Where things stand
- **Finished and in this branch**: the engine's own renderer on WebGPU with WebGL2 as the way out; TV support removed; challenges, sessions for 52in1, words in many languages, sliders, clips, controllers; missions, abilities, arenas, races without a road, stealth, actors and recordings, rest places, shells and grappling hooks, sieges; the new motion system with all its moves: running, stairs, jumps in chains, flips, dives, walls, ledges, ladders, ropes, bars, rails, doors, levers, carrying, sitting, work, blows, falls, ice, wind, water, and what he does by himself; the camera from behind and `controls: ['hero']`; the Playground with 66 stations and its lap. How it is all put together: [../notes/CONTRACT.md](../notes/CONTRACT.md).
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

Both joined without a clash on 26 December, before the character's moves were in.

## What was planned next
| Plan | Brief for an agent |
|---|---|
| Flagship character, all of it: [plans/motion.md](plans/motion.md), and the first critic's list: [plans/motion-critic.md](plans/motion-critic.md) | `flows/motion-feel.js`: two critics with their menders, then the lap, docs, other bodies and sets one can swap in (`motion-stage-2-now.js` is how the six packages of moves were briefed) |
| The wide world: [plans/wide.md](plans/wide.md) | `flows/wide-water.js` (water that carries, worlds of eight kilometres with maps, regions that burn and grow back), `wide-views.js` (mirrors, portals, light of hand-built rooms), `wide-cameras.js`, `wide-levels.js`, `wide-houses.js`, then `wide-fresh.js` |
| Kits: [plans/kits.md](plans/kits.md), [plans/kits-three.md](plans/kits-three.md) | `flows/kits-two.js` (its last part, the cities), `kit-run.js` (endless runners), `kit-garden.js` (farms, fishing, days, a bag, placing), `kit-street.js` (belt brawlers) |
| Bodies from code, `g.body` | `flows/flesh.js`, after the motion lanes are joined |
| Doubters who prove and mend what tests do not ask | `flows/sceptics-two.js`, last of all |

The files in `flows/` are scripts for the Workflow tool of Claude Code. They name folders of the old machine (`/tmp/claude-0/…/scratchpad`, `/home/user/wt`): the first lines, `S`, `M` and `WT`, have to point to folders of yours, and `wt.sh` in this folder makes the worktrees they speak of. `MOTION.md`, `WIDE.md` and `KITS.md` are `plans/motion.md`, `wide.md` and `kits.md`. The plans they mention are in `plans/`; the reviews of the twenty finished games are private and were given to the owner as a file.

## Worth knowing
- **One machine with four cores is the limit, not the number of agents.** More than about six agents that test at once make each other wait and run out of memory. Let GitHub run the suite.
- **To measure on a real card**: commit `1639e4c` still has `.github/workflows/look.yml` and its scripts, which draw, time and profile any example on GitHub's Mac: `git checkout 1639e4c -- .github`, choose `matrix.games`, change `.github/look.txt`, and put `[look]` into the commit message. Take them out again afterwards.
- **What to look at on a real card**: [look-at.md](look-at.md).
- **Small faults nobody has mended yet**: puddles in the rain show small square flecks in what they mirror; `audio.test` "a recorded track runs across its loop" failed twice on a busy machine in the lane `motion-habits`; a list made on the card before the card was lost and first drawn afterwards is refused; in split screen two rooms with different air share that of the first player inside; names nobody uses are still in `engine/` (`noUnusedLocals` finds about 80); `./geco net piggy` ended badly on a busy machine and wants a look on a quiet one; level one of `examples/towers` is too easy for a careful player.
- Nobody has tried a real phone, Safari, a real controller, or listened to the sound: see [../notes/NEXT.md](../notes/NEXT.md).

## The last commits
- `6ba6e6a`: **green in all 17 jobs, and merged into `main`**. Fresh clones on GitHub: 12 without a graphics card, 4 on a Mac with one, 1 in Firefox. It has everything named as finished above, with all moves of the character joined.
- After it: a script's tap on a thing waits until the view stands still, and a button that is missing after a tap says where the tap went.
- **One test fails now and then, only with a real card**: `tests/challenge.test.mjs`, "towers: each of its challenges". Its first tap on a building plot, one second after the start, did not open the ring of towers in two of five runs. The commit after `6ba6e6a` may have mended it (a view that still glided would explain it); if it fails again, its message now says where the tap went and where the plot is.
- Commits with `[skip ci]` change nothing that is tested, or were steps on the way.
