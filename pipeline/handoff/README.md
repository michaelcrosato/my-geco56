# Handoff, 1 January 2027

What is begun and not finished, what comes after it, and what one has to know for it. Nothing here runs at the moment. Take out what is done, and delete the folder when it is empty.

## Where things stand
`main` and the trunk `claude/stoic-galileo-xt6nmq`, on which work goes on, are one state: all 17 jobs on GitHub passed on it, and all groups of tests on a computer with a graphics card.

**In `main` since 26 December**
- The flagship character, after critics had played the Playground: ground, air, holds and hands, world, each mended twice and looked at again by somebody new.
- **The Playground as a place**: a half-ruined castle with a bell tower, a lake, a house whose roof opens, a town; for one or two; mended after each of two guests had judged it ("I would show it now as the best this engine can do"), and no dearer for a slow phone than other examples.
- Houses, castles and barns with an outside; cellars, metros and places below others; twin rooms, supplies that outlive a death; cities that live, water that carries, endless runs.
- **Far worlds and maps, views (mirrors, monitors, portals), gardens and bags, moves for two, bodies from code (`g.body`), ground that burns, freezes and grows back with prints, named places and paved squares**: each built, used by somebody who knew only the docs, mended, and looked at once more when all of them were one state. Then one agent built one small game out of ALL of them, and two doubted what no test asks (online and saved games; large games and other devices): thirty faults, nearly all BETWEEN the parts, mended since.
- Two rounds of speed, and whoever falls out of an online round finds back in.

## Begun: one branch on GitHub
[`wt/m-sets-a`](lanes/m-sets-a.md): sets of moves for blade, fists, guard, aim, cover and stealth, in the middle of building. It is not in `main`. `git fetch origin && pipeline/handoff/flows/wt.sh m-sets-a` gives the worktree `../wt/m-sets-a` with everything linked. It was cut from the trunk of 29 December: merge the trunk into it first. Files under engine/generated are made anew by `npm run gen`; `tests/motion-runs.json` is recorded anew, never solved by hand.

## What comes after, in this order
| | What | Page |
|---|---|---|
| 1 | The Playground: what makes one stay (lap, album, secrets, toys, a second player). Then the moves for agents who know only the docs, and all other bodies on the new moves | [next/y-stay.md](next/y-stay.md), [next/m-docs.md](next/m-docs.md), [next/m-bodies.md](next/m-bodies.md) |
| 2 | Cameras that understand the scene; light and walls of hand-built places | [next/w-camera.md](next/w-camera.md), [next/w-rooms.md](next/w-rooms.md) |
| 3 | Fishing, animals that are kept, people with days; brawls along a street | [next/k-life.md](next/k-life.md), [next/k-street.md](next/k-street.md) |
| 4 | Somebody new uses all of the wide world at once | `flows/wide-fresh.js` |
| 5 | Doubters prove and mend what tests do not ask; then the small faults below, README and notes, a fresh clone with and without a graphics card | `flows/sceptics-two.js` |

A lane goes: build, use by somebody who knows only the docs, mend; then the lead looks at its pictures, merges it, runs `npm run gen` and the whole suite, and pushes. Where several lanes come home at once, join them first and let somebody look at each once more in the joined state: what breaks, breaks between them (two had taken the same bit of a shader's key, three had each written the same helper). [flows/lanes.js](flows/lanes.js) does the first three for lanes named to it (a script for the Workflow tool of Claude Code; its first lines say what it wants). The other files in `flows/` are older: a lane's text in them from "YOUR PACKAGE" on is still good.

## What to read
[brief.md](brief.md) is for everybody. [news.md](news.md): what is there since the plans were written. [machine.md](machine.md): with and without a graphics card, how many agents at once. [moving.md](moving.md): whoever touches how somebody moves. [yard.md](yard.md): the Playground as a place. `plans/` are the designs, `reports/` what the builders of the moves measured, `tools/` small helpers: `why.sh <run> "<job>"` (why a job on GitHub failed), `verify.sh <commit> <tests…>` (proves a commit in a worktree of its own), `clash.py` and `solve.py` (what each side of a merge changed, word by word), `compare.mjs` (old engine against new), `late.mjs` (shaders that come too late), `say.mjs` and `blindlive.mjs` (what goes wrong in an example), `cost.mjs` (what a picture costs), `sheet.py` (many pictures on one sheet).

## Small faults and wishes nobody has taken up
- **A foe between camera and hero** is cut open by the near fade: jagged hollow shapes for some pictures. It should fade as a whole, as a friend does (`next/w-camera.md`).
- **Cities on a phone**: `./geco check cab` counts 1.2 million triangles at low quality, nearly all behind houses where nobody sees them. A block of houses is a rectangle with a height: whatever lies wholly behind one for an eye below its roofs need not be asked for (Copies.choose in engine/gpu/copies.ts; g.render.eyes knows who looks).
- **A room under the land** that crosses the level of the lakes floods, and people swim in it.
- **Far worlds**: two players in the air once took 743 draw calls; shores of lava are saw-toothed from the air, toxic lakes show faint rows of dots from 200 m; shade ends at 960 m; from 360 m up, on low, a paved square lacks a bite.
- **Views**: what one sees in a mirror or through a portal has no soft shade and no bounced light, g.lit leaves out what a mirror throws back, furry creatures lose their fur on the far side, only four openings at once cut whoever stands in them; the look ahead of 52in1's sessions does not foresee portals.
- **Two together**: behind a giant hands sink up to 28 cm into him; a smith's apron stands off like a board; whoever leads somebody in first person sees no hand.
- **Bodies from code**: in a roll a wide skirt stands open for a moment; one that is made in the middle of play holds the page up for 23 to 77 ms; a lantern lies in the fist like a club, for people of the library too.
- **Climbing and houses**: on a rope seen from behind, up on the stick swings and does not climb; sloping edges of gables cannot be held; the view loses her for a moment when she vaults a ridge; she passes through the top rungs of a ladder that stands much higher than its roof; brick blocks of a city stand half a lot back.
- **The view behind somebody**: what hides and has `body: 'none'` it does not know of (ten of a thousand stops in `haunted`: televisions, photographs, mirror frames); swimmers under a raft are found after two or three seconds. Since it no longer turns for somebody in plain sight, more stops are seen from above (25 of a thousand in `dungeon`). `pipeline/handoff/tools/seen/` counts such things.
- **Two at one machine**: `g.cutscene` plays only in the first one's half of a divided screen; one cannot join in the middle of play; with three or four on a phone held across the upper ones' slots are tiny.
- **Ways**: `goTo(bed)` can end outside at the wall of the house and still answer `true`; a body of 2.35 m is led to a house door that it does not fit through by stick (2.2 m fits). Twelve who are sent kilometres away at once make 122 patches of the map in one step, and the last of them gets his answer after a minute (he sets out meanwhile). More than 480 people awake, each in another 64 m of a large land, would probably make pieces of ground without end: nobody has measured it.
- **Ground that changes** takes people and loose things along, but not pickups that float nor what was given an exact height. A sill of a portal a little above the ground makes whoever comes through fall for a dozen steps (controller.ts).
- **At the wheel** some displays may still take the car for its driver (`p.entity` in engine/ui; `selfOf(p)` in engine/kit/person.ts knows better). Parts that are hung on a thing after the step that made it, and moved by pictures, are measured as they are drawn.
- **Somebody who is made when one comes near** (`lives` in examples/playground/houses.ts) costs a slow phone one late picture: 16 ms to make him, 16 to draw him for the first time. `doze.ts` could let him rest instead if a game could say from how many metres on.
- **Regions**: `fill({ seconds })` costs 1.7 ms a step on a land of 4 km and 7 on one of 8; a fire of kilometres that grows at 12 m/s costs 5.
- **Gardens**: a `warm` field turns white under frost although nothing freezes there; on a phone a tap just above the bar picks a slot of it.
- A list made on the card before the card was lost, and first drawn afterwards, is refused.
- Names nobody uses are still in `engine/`: `npx tsc --noEmit --noUnusedLocals` finds about 100.
- Never looked at on a real card: people in the blasts of `fx-gallery` (scene people) on high, the three levels of `towers` before anybody builds, the shell that breaks and the flight on the rope in `tea`.
- What only a person can try stands in [../notes/NEXT.md](../notes/NEXT.md).
