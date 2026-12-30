# Handoff, 30 December 2026

What is begun and not finished, what comes after it, and what one has to know for it. Nothing here runs at the moment. Take out what is done, and delete the folder when it is empty.

## Where things stand
`main` and the trunk `claude/stoic-galileo-xt6nmq`, on which work goes on, are one state: all 17 jobs on GitHub passed on it, and all 214 groups of tests on a computer with a graphics card.

**In `main` since 26 December**
- The flagship character, after critics had played the Playground: ground, air, holds and hands, world, each mended twice and looked at again by somebody new.
- Houses, castles and barns with an outside; cellars, metros and places below others; twin rooms, supplies that outlive a death.
- Cities that live, water that carries, endless runs.
- First versions of far worlds and maps, views (mirrors, monitors, portals), gardens and bags, moves for two, bodies of one's own (`g.body`).
- Two rounds of speed, and whoever falls out of an online round finds back in.

## Begun: eight branches on GitHub
None of them is in `main` as it stands there. Each has a page: how far it is, what comes next, what its builder said, what somebody found who knew only the docs.

| Branch | What | State |
|---|---|---|
| [`wt/w-far`](lanes/w-far.md) | far worlds, and maps for anything | mended; last tests to run, then home |
| [`wt/w-views`](lanes/w-views.md) | mirrors, monitors, portals | mended; half of the tests to run, then home |
| [`wt/k-garden`](lanes/k-garden.md) | gardens, days, bag, placing | mended; last tests to run, then home |
| [`wt/m-sets-b`](lanes/m-sets-b.md) | moves for two, feelings, ails, toys, work | mended; last tests to run, then home |
| [`wt/b-flesh`](lanes/b-flesh.md) | bodies of one's own | mended twice; last tests to run, then home |
| [`wt/w-regions`](lanes/w-regions.md) | ground that burns, freezes and grows back; prints, named places | built; fresh eyes, mend, home |
| [`wt/y-yard`](lanes/y-yard.md), [`wt/yard-merge`](lanes/y-yard.md) | the Playground as a place, its signs | built; three tests fail after the merge; fresh eyes, mend, home |
| [`wt/m-sets-a`](lanes/m-sets-a.md) | blade, fists, guard, aim, cover, stealth | in the middle of building |

**Take one up**: `git fetch origin && pipeline/handoff/flows/wt.sh w-far` gives the worktree `../wt/w-far` with everything linked. They were cut from the trunk of 29 December, before the second round of speed. Tried on 30 December, each clashes with `main` in at most three files beside the generated ones, which `npm run gen` makes anew: `world/land.ts`, `tools/browser.mjs` (far) · `engine/index.ts`, `render/air.ts` (views) · `kit/field.ts` (garden) · `char/motion/pose.ts` (sets b) · `core/aside.ts`, `core/thread.ts` (flesh) · `engine/index.ts`, `physics/physics.ts` (regions) · `physics/physics.ts`, `world/plants.ts`, `examples/playground/letters.ts` (yard) · none (sets a). `tests/motion-runs.json` is recorded anew, never solved by hand. Bring them home one at a time, with the whole suite between them.

## What comes after, in this order
| | What | Page |
|---|---|---|
| 1 | The Playground: what makes one stay (lap, album, secrets, toys, a second player). Then the moves for agents who know only the docs, and all other bodies on the new moves | [next/y-stay.md](next/y-stay.md), [next/m-docs.md](next/m-docs.md), [next/m-bodies.md](next/m-bodies.md) |
| 2 | Cameras that understand the scene; light and walls of hand-built places | [next/w-camera.md](next/w-camera.md), [next/w-rooms.md](next/w-rooms.md) |
| 3 | Fishing, animals that are kept, people with days; brawls along a street | [next/k-life.md](next/k-life.md), [next/k-street.md](next/k-street.md) |
| 4 | Somebody new uses all of the wide world at once | `flows/wide-fresh.js` |
| 5 | Doubters prove and mend what tests do not ask; then the small faults below, README and notes, a fresh clone with and without a graphics card | `flows/sceptics-two.js` |

A lane goes: build, use by somebody who knows only the docs, mend; then the lead looks at its pictures, merges it, runs `npm run gen` and the whole suite, and pushes. [flows/lanes.js](flows/lanes.js) does the first three for lanes named to it (a script for the Workflow tool of Claude Code; its first lines say what it wants). The other files in `flows/` are older: a lane's text in them from "YOUR PACKAGE" on is still good.

## What to read
[brief.md](brief.md) is for everybody. [news.md](news.md): what is there since the plans were written. [machine.md](machine.md): with and without a graphics card, how many agents at once. [moving.md](moving.md): whoever touches how somebody moves. [yard.md](yard.md): the Playground as a place. `plans/` are the designs, `reports/` what the builders of the moves measured, `tools/` small helpers: `why.sh <run> "<job>"` (why a job on GitHub failed), `verify.sh <commit> <tests…>` (proves a commit in a worktree of its own), `clash.py` and `solve.py` (what each side of a merge changed, word by word), `compare.mjs` (old engine against new), `late.mjs` (shaders that come too late), `say.mjs` and `blindlive.mjs` (what goes wrong in an example), `cost.mjs` (what a picture costs), `sheet.py` (many pictures on one sheet).

## Small faults and wishes nobody has taken up
- **A paved square in a meadow** cannot be asked for in one word (`g.pave` on `wt/w-regions` does it). `flat` in g.world keeps the grass, world.flatten() mows it: say so, or make them alike.
- **A foe between camera and hero** is cut open by the near fade: jagged hollow shapes for some pictures. It should fade as a whole (`next/w-camera.md`).
- **Cities on a phone**: `./geco check cab` counts 1.2 million triangles at low quality, nearly all behind houses where nobody sees them. A block of houses is a rectangle with a height: whatever lies wholly behind one for an eye below its roofs need not be asked for (Copies.choose in engine/gpu/copies.ts). After `wt/w-views`, which makes one list of eyes.
- **A room under the land** that crosses the level of the lakes floods, and people swim in it.
- A list made on the card before the card was lost, and first drawn afterwards, is refused.
- Names nobody uses are still in `engine/`: `npx tsc --noEmit --noUnusedLocals` finds about 100.
- Never looked at on a real card: people in the blasts of `fx-gallery` (scene people) on high, the three levels of `towers` before anybody builds, the shell that breaks and the flight on the rope in `tea`.
- What only a person can try stands in [../notes/NEXT.md](../notes/NEXT.md).
