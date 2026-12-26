# Handoff, 26 December 2026

The last session stopped because its allowance ran out, not because the work was done. This folder holds what it had in its hands. Delete it when nothing in it is needed any more.

## Where things stand
- **Finished and in this branch**: the engine's own renderer on WebGPU with WebGL2 as the way out; TV support removed; challenges, sessions for 52in1, words in many languages, sliders, clips, controllers; missions, abilities, arenas, races without a road, stealth, actors and recordings, rest places, shells and grappling hooks, sieges; the new motion system, stage 1 (standing, walking, running, jumping, stairs). How it is all put together: [../notes/CONTRACT.md](../notes/CONTRACT.md).
- **Unfinished**: the ten lanes below, each a branch of its own, packed into `lanes.bundle`.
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
| `motion` | mends of the first critic's list ([plans/motion-critic.md](plans/motion-critic.md)): jumps that all look like one squat, landings without contact, first steps by chance, stairs taken like a giant | done: 19 of the 21 points fully, two in part (sprinting over a hill, the roll); a second critic was to follow |
| `motion-air` | jumps in chains, flips, dives, rolls, landings, with their stations in the Playground | nearly done, tests written |
| `motion-walls` | wall runs and jumps, ledges, ladders, cliffs, bars, ropes, rails, vaults | nearly done |
| `motion-hands` | hands on what one uses: doors, levers, chests, carrying, tools and work, sitting, lying | nearly done |
| `motion-world` | what the world does to him: wind, ice, mud, coals, blows, water, squeezing through | done, reported finished by its builder |
| `motion-habits` | what he does by himself: looks, breath, a hand along the wall, signs of cold and of tiredness | nearly done |
| `motion-camera` | the camera from behind (tunnels, walls, falls) and `controls: ['hero']`, the whole set of buttons on every device | nearly done |
| `n-eyes` | an art director's comparison of every example with the old engine, small mends of looks | nearly done |
| `k-city` | cities that live: traffic that gives way, walkers, police | only begun |
| `w-houses` | houses with an outside: roofs, fronts, windows that glow ([picture of what is wrong](plans/house-from-outside.jpg)) | begun, first roofs |

**Join the motion lanes first, and in this order**: `motion`, `motion-camera`, `motion-world`, `motion-air`, `motion-walls`, `motion-hands`, `motion-habits`. They all touch `engine/char/motion/` (`limbs.ts`, `poser.ts`, `stances.ts`, `knobs.ts`), the lists of stations in `examples/playground` and `engine/needs/lines.json`. Tried against this branch on 26 December, one by one: `motion-hands`, `n-eyes`, `k-city` and `w-houses` join without a clash; the others clash in a few places of `poser.ts`, `law.ts`, `drive.ts`, `runner.ts`, `entity.ts`, `lively.ts`, `docs/heroes.md`, `tests/motion-runs.json` (record it anew) and in `engine/generated/` (make it anew with `npm run gen`). After each: `npm run gen`, `npx tsc -p tsconfig.json --noEmit`, then the `tests/motion-*.test.mjs`. When the look has changed on purpose: `RECORD=all node --test tests/motion-face.test.mjs`, and `face` and `rules` must stay as they were unless a rule was meant to change. Then look at strips (`node tools/strip.mjs --yard <station>`) and play the Playground.

## What was planned next
| Plan | Brief for an agent |
|---|---|
| Flagship character, all of it: [plans/motion.md](plans/motion.md) | `flows/motion-stage-2-now.js`: after the join come two critics, the lap, docs, bodies and sets one can swap in |
| The wide world: [plans/wide.md](plans/wide.md) | `flows/wide-water.js` (water that carries, worlds of eight kilometres with maps, regions that burn and grow back), `wide-views.js` (mirrors, portals, light of hand-built rooms), `wide-cameras.js`, `wide-levels.js`, `wide-houses.js`, then `wide-fresh.js` |
| Kits: [plans/kits.md](plans/kits.md), [plans/kits-three.md](plans/kits-three.md) | `flows/kits-two.js` (its last part, the cities), `kit-run.js` (endless runners), `kit-garden.js` (farms, fishing, days, a bag, placing), `kit-street.js` (belt brawlers) |
| Bodies from code, `g.body` | `flows/flesh.js`, after the motion lanes are joined |
| Doubters who prove and mend what tests do not ask | `flows/sceptics-two.js`, last of all |

The files in `flows/` are scripts for the Workflow tool of Claude Code. They name folders of the old machine (`/tmp/claude-0/…/scratchpad`, `/home/user/wt`): the first lines, `S` and `WT`, have to point to folders of yours. The plans they mention are in `plans/`; the reviews of the twenty finished games are private and were given to the owner as a file.

## Worth knowing
- **One machine with four cores is the limit, not the number of agents.** More than about six agents that test at once make each other wait and run out of memory. Let GitHub run the suite.
- **To measure on a real card**: commit `1639e4c` still has `.github/workflows/look.yml` and its scripts, which draw, time and profile any example on GitHub's Mac: `git checkout 1639e4c -- .github`, choose `matrix.games`, change `.github/look.txt`, and put `[look]` into the commit message. Take them out again afterwards.
- **Small faults nobody has mended yet**: a list made on the card before the card was lost and first drawn afterwards is refused; in split screen two rooms with different air share that of the first player inside; names nobody uses are still in `engine/` (`noUnusedLocals` finds about 80); `./geco net piggy` ended badly on a busy machine and wants a look on a quiet one; level one of `examples/towers` is too easy for a careful player.
- Nobody has tried a real phone, Safari, a real controller, or listened to the sound: see [../notes/NEXT.md](../notes/NEXT.md).

## The last commits
- `5637980`: **green in all 17 jobs, and merged into `main`**. Fresh clones on GitHub: 12 without a graphics card, 4 on a Mac with one, 1 in Firefox. It has everything named as finished above.
- What this branch has beyond it touches only this folder, unless a commit says otherwise.
