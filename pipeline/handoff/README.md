# Handoff, 26 December 2026

The last session stopped because its allowance ran out, not because the work was done. This folder holds what it had in its hands. Delete it when nothing in it is needed any more.

## Where things stand
- **Finished and in this branch**: the engine's own renderer on WebGPU with WebGL2 as the way out; TV support removed; challenges, sessions for 52in1, words in many languages, sliders, clips, controllers; missions, abilities, arenas, races without a road, stealth, actors and recordings, rest places, shells and grappling hooks, sieges; the new motion system, stage 1 (standing, walking, running, jumping, stairs). How it is all put together: [../notes/CONTRACT.md](../notes/CONTRACT.md).
- **Unfinished**: the lanes below, each a branch of its own, packed into `lanes.bundle`.
- **Tests**: GitHub runs all of them for every push: 12 jobs without a graphics card, 4 on a Mac with one, 1 in Firefox. Commit `0fb6857` was green in all 17. The newest state that passed everything is named in the last section, and is what `main` holds.

## Take up a lane
```bash
git fetch --unshallow origin 2>/dev/null; git fetch pipeline/handoff/lanes.bundle 'refs/handoff/*:refs/heads/handoff/*'
```
```bash
git worktree add ../motion-air handoff/motion-air
```
`lanes.txt` lists commit, base and size of each; `reports/` holds what the builders of finished lanes wrote for whoever comes next, including whose version to take where two lanes changed the same lines: read it before you join. A last commit called "Handoff: what was not committed yet" is work in progress.

| Lane | What it is | State |
|---|---|---|
| `motion` | mends of the first critic's list ([plans/motion-critic.md](plans/motion-critic.md)): jumps, landings, first steps, stops, stairs | done: 19 of 21 points fully, two in part |
| `motion-habits` | what he does by himself: a hand along the wall, looks, breath, balance, sitting down when nobody plays | done |
| `motion-habits-try` | **`motion` and `motion-habits` joined, clashes solved, their tests green**: take this one in place of the two | done |
| `motion-camera` | the camera from behind (tunnels, walls, falls) and `controls: ['hero']`, the whole set of buttons on every device | done |
| `motion-world` | what the world does to him: wind, ice, mud, coals, blows, water, squeezing through | done |
| `motion-air` | jumps in chains, flips, dives, rolls, pounds, with their stations in the Playground | done |
| `motion-walls` | wall runs and jumps, ledges, ladders, cliffs, bars, ropes, rails, vaults | done |
| `motion-hands` | hands on what one uses: doors, levers, chests, carrying, tools and work, sitting, lying | done |
| `k-city` | cities that live: traffic that gives way, walkers, police | only begun: `engine/kit/traffic/` |
| `w-houses` | houses with an outside: roofs, fronts, windows that glow ([picture of what is wrong](plans/house-from-outside.jpg)) | begun: `engine/world/level/outside/` |

"Done" means: its builder has proven it alone, in its own lane. Nobody has seen the lanes together yet.

**The join has begun, and this branch holds it.** Joined: `motion`, `motion-habits`, `motion-camera`, `motion-world`, `motion-air` and `motion-walls`; the whole lap of the yard runs clean, there and back. Still to join: `motion-hands` (20 files clash, nearly all of them because both sides added something). What is not proven yet on the joined state: the whole suite, and pictures on a real card. Known: the camera's test asks more of the new stations than it was made for (`startle` brings the camera to 1.2 m), and `docs characters` has grown too long for `tests/docs-command.test.mjs`. `main` has none of it: it holds the last state that passed the whole suite.

How it is done, lane by lane: merge, solve, `npm run gen`, types, tests, and at the end the recorded runs anew. So many files clash, lane against lane, without those in `engine/generated/`, which `npm run gen` makes anew:

| | this branch | habits-try | camera | world | air | walls |
|---|---|---|---|---|---|---|
| `motion-habits-try` | 6 | | | | | |
| `motion-camera` | 1 | 2 | | | | |
| `motion-world` | 4 | 9 | 0 | | | |
| `motion-air` | 0 | 5 | 3 | 17 | | |
| `motion-walls` | 0 | 11 | 2 | 13 | 15 | |
| `motion-hands` | 0 | 12 | 2 | 10 | 10 | 15 |

Nearly all of them are in `engine/char/motion/`: `poser.ts`, `limbs.ts`, `stances.ts`, `springs.ts`, `body.ts`, `law.ts`, `runner.ts`. The builders say in `reports/` whose version to take. `k-city` and `w-houses` clash with nothing. After each: `npm run gen`, `npx tsc -p tsconfig.json --noEmit`, then the `tests/motion-*.test.mjs`. When the look has changed on purpose: `RECORD=all node --test tests/motion-face.test.mjs`, and `face` and `rules` must stay as they were unless a rule was meant to change. Then look at strips (`node tools/strip.mjs --yard <station>`) and play the Playground.

## What was planned next
| Plan | Brief for an agent |
|---|---|
| Flagship character, all of it: [plans/motion.md](plans/motion.md) | `flows/motion-join.js`: joins the lanes, then come two critics, the lap, docs, other bodies and sets one can swap in (`motion-stage-2-now.js` is how the six packages of moves were briefed) |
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
- `5637980`: **green in all 17 jobs, twice, and merged into `main`**. Fresh clones on GitHub: 12 without a graphics card, 4 on a Mac with one, 1 in Firefox.
- `09b8b83`: an art director's comparison of all examples with the old engine came home (leaves, grass, crowns, rough mirrors, haze, shaders that came late). Its report: [reports/n-eyes.md](reports/n-eyes.md). Its own run on GitHub was under way when this was written: look at the last run of `test` on this branch.
- Commits with `[skip ci]` change this folder only.
